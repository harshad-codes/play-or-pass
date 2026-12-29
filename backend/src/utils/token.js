import jwt from 'jsonwebtoken';

const TOKEN_EXPIRY = '7d';

export class MissingJwtSecretError extends Error {
  constructor() {
    super('JWT_SECRET is not configured on the server.');
    this.name = 'MissingJwtSecretError';
  }
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new MissingJwtSecretError();
  }
  return secret;
}

export function signAuthToken(user) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      id: String(user._id),
      role: user.role,
    },
    secret,
    {
      expiresIn: TOKEN_EXPIRY,
    }
  );
}

export function verifyAuthToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret);
}
