import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Ground from '../models/Ground.js';
import StatusReport from '../models/StatusReport.js';
import {
  BUSY_PATTERN_DAYS,
  buildBusyPattern,
  estimateDrying,
} from '../utils/groundInsights.js';
import { getGroundLiveSummary } from '../utils/liveSummary.js';
import {
  extractLatLngFromLocation,
  fetchWeatherForCoords,
} from '../utils/weatherClient.js';

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

export async function getGroundInsights(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const ground = await Ground.findOne({ _id: id, status: 'approved' })
      .select('_id location surfaceType')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const now = new Date();
    const cutoff = new Date(
      now.getTime() - BUSY_PATTERN_DAYS * 24 * 60 * 60 * 1000
    );

    const latLng = extractLatLngFromLocation(ground.location);
    if (!latLng) {
      console.warn(
        `[weather] Ground ${ground._id} has missing or invalid coordinates`
      );
    }

    const [weather, liveSummary, historyReports] = await Promise.all([
      latLng
        ? fetchWeatherForCoords(latLng.lat, latLng.lng, { now })
        : Promise.resolve(null),
      getGroundLiveSummary(ground._id, now),
      StatusReport.find({
        ground: ground._id,
        createdAt: { $gte: cutoff },
      })
        .select('crowd createdAt')
        .lean(),
    ]);

    const drying = estimateDrying({
      weather,
      surfaceType: ground.surfaceType,
      latestCondition: liveSummary.condition,
      now,
    });

    const busyPattern = buildBusyPattern(historyReports, now);

    res.set('Cache-Control', 'no-store');
    return res.status(200).json({
      groundId: String(ground._id),
      weather,
      drying,
      busyPattern,
    });
  } catch (error) {
    return next(error);
  }
}
