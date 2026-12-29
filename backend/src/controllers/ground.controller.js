import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Ground, {
  ACCESS_TYPES,
  PITCH_TYPES,
  SURFACE_TYPES,
  isValidCoordinates,
  isValidHttpUrl,
} from '../models/Ground.js';

const DEFAULT_RADIUS_KM = 5;
const MAX_RADIUS_KM = 200;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

export async function listGrounds(req, res, next) {
  try {
    if (!ensureDatabase(res)) {
      return;
    }

    const { search, area, accessType, lat, lng, radiusKm } = req.query;
    const filter = { status: 'approved' };

    if (typeof search === 'string' && search.trim()) {
      const pattern = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { name: pattern },
        { area: pattern },
        { description: pattern },
      ];
    }

    if (typeof area === 'string' && area.trim()) {
      filter.area = new RegExp(escapeRegex(area.trim()), 'i');
    }

    if (accessType !== undefined && String(accessType).trim() !== '') {
      const normalizedAccess = String(accessType).trim();
      if (!ACCESS_TYPES.includes(normalizedAccess)) {
        return res.status(400).json({
          error: `Invalid accessType. Must be one of: ${ACCESS_TYPES.join(', ')}`,
        });
      }
      filter.accessType = normalizedAccess;
    }

    const hasLat = lat !== undefined && String(lat).trim() !== '';
    const hasLng = lng !== undefined && String(lng).trim() !== '';
    const hasRadius = radiusKm !== undefined && String(radiusKm).trim() !== '';

    if (hasLat || hasLng || hasRadius) {
      if (!hasLat || !hasLng) {
        return res.status(400).json({
          error: 'Both lat and lng are required for nearby search.',
        });
      }

      const parsedLat = Number(lat);
      const parsedLng = Number(lng);
      const parsedRadiusKm = hasRadius ? Number(radiusKm) : DEFAULT_RADIUS_KM;

      if (
        !Number.isFinite(parsedLat) ||
        parsedLat < -90 ||
        parsedLat > 90
      ) {
        return res.status(400).json({
          error: 'lat must be a finite number between -90 and 90.',
        });
      }

      if (
        !Number.isFinite(parsedLng) ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        return res.status(400).json({
          error: 'lng must be a finite number between -180 and 180.',
        });
      }

      if (
        !Number.isFinite(parsedRadiusKm) ||
        parsedRadiusKm <= 0 ||
        parsedRadiusKm > MAX_RADIUS_KM
      ) {
        return res.status(400).json({
          error: `radiusKm must be a number greater than 0 and at most ${MAX_RADIUS_KM}.`,
        });
      }

      filter.location = {
        $nearSphere: {
          $geometry: {
            type: 'Point',
            coordinates: [parsedLng, parsedLat],
          },
          $maxDistance: parsedRadiusKm * 1000,
        },
      };
    }

    const grounds = await Ground.find(filter);

    return res.status(200).json({
      count: grounds.length,
      grounds,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getGroundById(req, res, next) {
  try {
    if (!ensureDatabase(res)) {
      return;
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        error: 'Invalid ground ID.',
      });
    }

    const ground = await Ground.findOne({ _id: id, status: 'approved' });

    if (!ground) {
      return res.status(404).json({
        error: 'Ground not found.',
      });
    }

    return res.status(200).json(ground);
  } catch (error) {
    return next(error);
  }
}

// NOTE: Authentication and authorization middleware will be added in the auth step.
// This endpoint is currently unprotected and must not be treated as secure in production.
export async function createGround(req, res, next) {
  try {
    const {
      name,
      area,
      city,
      location,
      accessType,
      surfaceType,
      pitchType,
      description,
      photos,
    } = req.body ?? {};

    const errors = [];

    if (typeof name !== 'string' || !name.trim()) {
      errors.push('name is required and must be a non-empty string.');
    }

    if (typeof area !== 'string' || !area.trim()) {
      errors.push('area is required and must be a non-empty string.');
    }

    if (city !== undefined && (typeof city !== 'string' || !city.trim())) {
      errors.push('city must be a non-empty string if provided.');
    }

    if (
      !location ||
      typeof location !== 'object' ||
      (location.type !== undefined && location.type !== 'Point') ||
      !isValidCoordinates(location.coordinates)
    ) {
      errors.push(
        'location must be a GeoJSON Point with coordinates [longitude, latitude] in valid ranges.'
      );
    }

    if (typeof accessType !== 'string' || !ACCESS_TYPES.includes(accessType)) {
      errors.push(`accessType is required and must be one of: ${ACCESS_TYPES.join(', ')}.`);
    }

    if (surfaceType !== undefined && !SURFACE_TYPES.includes(surfaceType)) {
      errors.push(`surfaceType must be one of: ${SURFACE_TYPES.join(', ')}.`);
    }

    if (pitchType !== undefined && !PITCH_TYPES.includes(pitchType)) {
      errors.push(`pitchType must be one of: ${PITCH_TYPES.join(', ')}.`);
    }

    if (description !== undefined && typeof description !== 'string') {
      errors.push('description must be a string if provided.');
    }

    if (
      photos !== undefined &&
      (!Array.isArray(photos) || !photos.every(isValidHttpUrl))
    ) {
      errors.push('photos must be an array of valid http/https URL strings.');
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

    // Explicitly whitelist fields and force status to 'pending' and isDemo to false.
    const ground = await Ground.create({
      name: name.trim(),
      area: area.trim(),
      city: city !== undefined ? city.trim() : undefined,
      location: {
        type: 'Point',
        coordinates: [location.coordinates[0], location.coordinates[1]],
      },
      accessType,
      surfaceType,
      pitchType,
      description: description !== undefined ? description.trim() : undefined,
      photos,
      status: 'pending',
      isDemo: false,
    });

    return res.status(201).json(ground);
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        error: 'Validation failed.',
        details: Object.values(error.errors).map((err) => err.message),
      });
    }
    return next(error);
  }
}
