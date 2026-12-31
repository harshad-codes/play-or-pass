import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import User from '../models/User.js';
import { MissingJwtSecretError, verifyAuthToken } from '../utils/token.js';

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch (error) {
    if (error instanceof MissingJwtSecretError) {
      return res.status(500).json({ error: error.message });
    }
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }

  if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }

  if (!isDbConnected()) {
    return res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
  }

  try {
    const user = await User.findById(decoded.id).select('-passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function getOptionalAuthUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  try {
    const decoded = verifyAuthToken(token);
    if (!decoded?.id || !mongoose.isValidObjectId(decoded.id) || !isDbConnected()) {
      return null;
    }

    const user = await User.findById(decoded.id).select('_id name role').lean();
    return user || null;
  } catch {
    // Guest detail requests must never fail due to missing/invalid/expired optional tokens.
    return null;
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden: you do not have permission to perform this action.',
      });
    }

    return next();
  };
}
