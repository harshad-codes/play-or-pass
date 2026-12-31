import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Ground from '../models/Ground.js';
import {
  DEFAULT_LIMIT,
  DEFAULT_RADIUS_KM,
  EARTH_RADIUS_KM,
  MAX_LIMIT,
  MAX_RADIUS_KM,
  haversineKm,
  rankAlternativeCandidates,
  roundDistanceKm,
  scoreAlternativeCandidate,
} from '../utils/alternativesRanking.js';
import {
  emptyHeadingSummary,
  getHeadingSummariesForGrounds,
} from '../utils/headingSummary.js';
import {
  emptyLiveSummary,
  getLiveSummariesForGrounds,
} from '../utils/liveSummary.js';

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

export async function getGroundAlternatives(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { lat, lng, radiusKm, limit } = req.query;
    const errors = [];

    const hasLat = lat !== undefined && String(lat).trim() !== '';
    const hasLng = lng !== undefined && String(lng).trim() !== '';
    let parsedLat = null;
    let parsedLng = null;

    if (hasLat || hasLng) {
      if (!hasLat || !hasLng) {
        errors.push('Both lat and lng must be provided together.');
      } else {
        parsedLat = Number(lat);
        parsedLng = Number(lng);
        if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
          errors.push('lat must be a finite number between -90 and 90.');
        }
        if (
          !Number.isFinite(parsedLng) ||
          parsedLng < -180 ||
          parsedLng > 180
        ) {
          errors.push('lng must be a finite number between -180 and 180.');
        }
      }
    }

    let parsedRadiusKm = DEFAULT_RADIUS_KM;
    if (radiusKm !== undefined && String(radiusKm).trim() !== '') {
      parsedRadiusKm = Number(radiusKm);
      if (
        !Number.isFinite(parsedRadiusKm) ||
        parsedRadiusKm <= 0 ||
        parsedRadiusKm > MAX_RADIUS_KM
      ) {
        errors.push(
          `radiusKm must be a number greater than 0 and at most ${MAX_RADIUS_KM}.`
        );
      }
    }

    let parsedLimit = DEFAULT_LIMIT;
    if (limit !== undefined && String(limit).trim() !== '') {
      parsedLimit = Number(limit);
      if (
        !Number.isInteger(parsedLimit) ||
        parsedLimit < 1 ||
        parsedLimit > MAX_LIMIT
      ) {
        errors.push(`limit must be an integer between 1 and ${MAX_LIMIT}.`);
      }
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

    const sourceGround = await Ground.findOne({ _id: id, status: 'approved' })
      .select('_id location')
      .lean();
    if (!sourceGround) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    // Distance and candidate radius are measured from user location when provided,
    // otherwise from the source ground's coordinates.
    const useUserLocation = parsedLat !== null && parsedLng !== null;
    const refLng = useUserLocation
      ? parsedLng
      : sourceGround.location.coordinates[0];
    const refLat = useUserLocation
      ? parsedLat
      : sourceGround.location.coordinates[1];
    const distanceFrom = useUserLocation ? 'you' : 'this ground';

    const radiusRadians = parsedRadiusKm / EARTH_RADIUS_KM;

    const candidates = await Ground.find({
      _id: { $ne: sourceGround._id },
      status: 'approved',
      accessType: { $ne: 'restricted' },
      location: {
        $geoWithin: {
          $centerSphere: [[refLng, refLat], radiusRadians],
        },
      },
    })
      .select(
        '_id name area city accessType surfaceType pitchType description isDemo location'
      )
      .lean();

    const candidateIds = candidates.map((ground) => ground._id);
    const now = new Date();
    const [liveSummariesMap, headingSummariesMap] = await Promise.all([
      getLiveSummariesForGrounds(candidateIds, now),
      getHeadingSummariesForGrounds(candidateIds, now),
    ]);

    const scored = candidates.map((ground) => {
      const key = String(ground._id);
      const [candLng, candLat] = ground.location.coordinates;
      const distanceKm = roundDistanceKm(
        haversineKm(refLat, refLng, candLat, candLng)
      );
      const liveSummary = liveSummariesMap.get(key) ?? emptyLiveSummary();
      const headingSummary =
        headingSummariesMap.get(key) ?? emptyHeadingSummary();

      const { score, reasons, warnings } = scoreAlternativeCandidate({
        ground,
        distanceKm,
        liveSummary,
        headingSummary,
      });

      return {
        _id: key,
        name: ground.name,
        area: ground.area,
        city: ground.city,
        accessType: ground.accessType,
        surfaceType: ground.surfaceType,
        pitchType: ground.pitchType,
        description: ground.description || '',
        isDemo: Boolean(ground.isDemo),
        distanceKm,
        score,
        reasons,
        warnings,
        liveSummary,
        headingSummary,
      };
    });

    const alternatives = rankAlternativeCandidates(scored).slice(
      0,
      parsedLimit
    );

    res.set('Cache-Control', 'no-store');
    return res.status(200).json({
      sourceGroundId: String(sourceGround._id),
      distanceFrom,
      radiusKm: parsedRadiusKm,
      count: alternatives.length,
      alternatives,
    });
  } catch (error) {
    return next(error);
  }
}
