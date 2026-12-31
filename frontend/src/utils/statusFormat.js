export const ACCESS_BADGE_STYLES = {
  public: {
    label: 'Public',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  college: {
    label: 'College',
    className: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  'permission-needed': {
    label: 'Permission needed',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  restricted: {
    label: 'Restricted',
    className: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
};

export const CONDITION_OPTIONS = [
  { value: 'playable', label: 'Playable' },
  { value: 'wet', label: 'Wet' },
  { value: 'waterlogged', label: 'Waterlogged' },
  { value: 'lights-off', label: 'Lights off' },
  { value: 'unsafe', label: 'Unsafe' },
];

export const CROWD_OPTIONS = [
  { value: 'empty', label: 'Empty' },
  { value: 'few', label: 'Few' },
  { value: 'busy', label: 'Busy' },
  { value: 'full', label: 'Full' },
];

export const CONDITION_STYLES = {
  playable: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  wet: 'bg-amber-50 text-amber-800 ring-amber-200',
  waterlogged: 'bg-sky-50 text-sky-800 ring-sky-200',
  'lights-off': 'bg-slate-200 text-slate-800 ring-slate-300',
  unsafe: 'bg-rose-50 text-rose-800 ring-rose-200',
};

export const CROWD_STYLES = {
  empty: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  few: 'bg-sky-50 text-sky-800 ring-sky-200',
  busy: 'bg-amber-50 text-amber-800 ring-amber-200',
  full: 'bg-rose-50 text-rose-800 ring-rose-200',
};

export const CONFIDENCE_STYLES = {
  high: 'bg-emerald-100 text-emerald-900',
  medium: 'bg-amber-100 text-amber-900',
  low: 'bg-slate-200 text-slate-700',
};

export function formatLabel(value) {
  if (!value) {
    return 'Unknown';
  }
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatConditionLabel(value) {
  const match = CONDITION_OPTIONS.find((item) => item.value === value);
  return match ? match.label : formatLabel(value);
}

export function formatCrowdLabel(value) {
  const match = CROWD_OPTIONS.find((item) => item.value === value);
  return match ? match.label : formatLabel(value);
}

export function formatAgeMinutes(ageMinutes) {
  if (typeof ageMinutes !== 'number' || !Number.isFinite(ageMinutes)) {
    return '';
  }
  if (ageMinutes < 1) {
    return 'Just now';
  }
  if (ageMinutes < 60) {
    return `${ageMinutes} min ago`;
  }
  const hours = Math.floor(ageMinutes / 60);
  const mins = ageMinutes % 60;
  if (mins === 0) {
    return `${hours} hr ago`;
  }
  return `${hours} hr ${mins} min ago`;
}

export function formatRelativeAgeFromIso(isoDate) {
  if (!isoDate) {
    return '';
  }
  const ms = new Date(isoDate).getTime();
  if (!Number.isFinite(ms)) {
    return '';
  }
  const diffMinutes = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return formatAgeMinutes(diffMinutes);
}

export function formatExpiresIn(expiresAtIso) {
  if (!expiresAtIso) {
    return '';
  }
  const ms = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(ms)) {
    return '';
  }
  const diffMinutes = Math.ceil((ms - Date.now()) / 60000);
  if (diffMinutes <= 0) {
    return 'Expired';
  }
  if (diffMinutes < 60) {
    return `Expires in ${diffMinutes} min`;
  }
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (mins === 0) {
    return `Expires in ${hours} hr`;
  }
  return `Expires in ${hours} hr ${mins} min`;
}

export const ARRIVAL_OPTIONS = [5, 15, 30, 45, 60, 90, 120];

export function formatNextArrival(isoDate) {
  if (!isoDate) {
    return '';
  }
  const ms = new Date(isoDate).getTime();
  if (!Number.isFinite(ms)) {
    return '';
  }
  const diffMinutes = Math.ceil((ms - Date.now()) / 60000);
  if (diffMinutes <= 0) {
    return 'Arriving now';
  }
  if (diffMinutes < 60) {
    return `in ${diffMinutes} min`;
  }
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (mins === 0) {
    return `in ${hours} hr`;
  }
  return `in ${hours} hr ${mins} min`;
}

export function formatTimeOnly(isoDate) {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTimestamp(isoDate) {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
