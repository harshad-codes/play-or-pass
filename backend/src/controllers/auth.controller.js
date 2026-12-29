import bcrypt from 'bcryptjs';
import { isDbConnected } from '../config/db.js';
import User, { EMAIL_REGEX } from '../models/User.js';
import {
  MissingJwtSecretError,
  getJwtSecret,
  signAuthToken,
} from '../utils/token.js';

const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_SALT_ROUNDS = 10;

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body ?? {};
    const errors = [];

    if (typeof name !== 'string' || !name.trim()) {
      errors.push('name is required and must be a non-empty string.');
    }

    const normalizedEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push('A valid email address is required.');
    }

    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      errors.push(`password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: errors,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    // Fail before writing a user if JWT_SECRET is not configured.
    getJwtSecret();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    // Explicitly force role to 'player' regardless of any role sent by the client.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'player',
    });

    const token = signAuthToken(user);

    return res.status(201).json({
      token,
      user: user.toSafeObject(),
    });
  } catch (error) {
    if (error instanceof MissingJwtSecretError) {
      return res.status(500).json({ error: error.message });
    }
    if (error?.code === 11000) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
      });
    }
    if (error?.name === 'ValidationError') {
      return res.status(400).json({
        error: 'Validation failed.',
        details: Object.values(error.errors).map((err) => err.message),
      });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body ?? {};
    const normalizedEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (
      !normalizedEmail ||
      !EMAIL_REGEX.test(normalizedEmail) ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({
        error: 'A valid email and password are required.',
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    getJwtSecret();

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+passwordHash'
    );
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user);

    return res.status(200).json({
      token,
      user: user.toSafeObject(),
    });
  } catch (error) {
    if (error instanceof MissingJwtSecretError) {
      return res.status(500).json({ error: error.message });
    }
    return next(error);
  }
}

export function getMe(req, res) {
  return res.status(200).json({
    user: req.user.toSafeObject(),
  });
}
