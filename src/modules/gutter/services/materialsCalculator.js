import {
  computeDownspoutFootage,
  computeGutterQty,
  deriveEndCapsFromSections,
} from "@/modules/gutter/services/gutter.service";

const GUTTER_COIL_EXTRA_FT = 6;
const GUTTER_COIL_LBS_PER_FT = 0.48;
const HIDDEN_HANGERS_DIVISOR = 2;
const HIDDEN_HANGERS_BASE = 3;
const DOWNPIPE_LENGTH_FT = 10;
const INTERNAL_SCREWS_PER_OFFSET = 6;
const INTERNAL_SCREWS_PER_ELBOW = 6;

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toNonNegativeNumber = (value) => {
  const numeric = toNumber(value);
  return numeric > 0 ? numeric : 0;
};

const hasNumericValue = (value) => {
  if (value === null || value === undefined || value === "") return false;
  return Number.isFinite(Number(value));
};

const pickPreferredNumber = (preferred, fallback) =>
  hasNumericValue(preferred)
    ? toNonNegativeNumber(preferred)
    : toNonNegativeNumber(fallback);

const pickFirstText = (...values) => {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
};

const ceilNonNegative = (value) => Math.ceil(toNonNegativeNumber(value));

const normalizeSection = (section) => {
  const source = section && typeof section === "object" ? section : {};

  return {
    sides: toNonNegativeNumber(source.sides ?? source.segments),
    length: toNonNegativeNumber(source.length),
    height: toNonNegativeNumber(source.height),
    downspoutQty: toNonNegativeNumber(source.downspoutQty ?? source.downspout_qty),
    gutterColor: pickFirstText(source.gutterColor),
    downspoutColor: pickFirstText(source.downspoutColor, source.gutterColor),
    gutterFt: hasNumericValue(source.gutterFt) ? toNonNegativeNumber(source.gutterFt) : null,
    downspoutFt: hasNumericValue(source.downspoutFt)
      ? toNonNegativeNumber(source.downspoutFt)
      : null,
  };
};

const dominantColor = (sections, key) => {
  const tally = new Map();

  sections.forEach((section) => {
    const color = pickFirstText(section?.[key]);
    if (!color) return;
    tally.set(color, (tally.get(color) || 0) + 1);
  });

  let winner = "";
  let winnerCount = -1;

  tally.forEach((count, color) => {
    if (count > winnerCount) {
      winner = color;
      winnerCount = count;
    }
  });

  return winner;
};

const deriveMetricsFromSections = (sectionRows) => {
  const sections = (Array.isArray(sectionRows) ? sectionRows : []).map(normalizeSection);

  const totalGutterFt = sections.reduce((sum, section) => {
    const fallback = computeGutterQty(section.sides, section.length);
    const gutterFt = section.gutterFt === null ? fallback : section.gutterFt;
    return sum + toNonNegativeNumber(gutterFt);
  }, 0);

  const totalDownspoutFt = sections.reduce((sum, section) => {
    const fallback = computeDownspoutFootage(section.height, section.downspoutQty);
    const downspoutFt = section.downspoutFt === null ? fallback : section.downspoutFt;
    return sum + toNonNegativeNumber(downspoutFt);
  }, 0);

  const totalDownspoutQty = sections.reduce(
    (sum, section) => sum + toNonNegativeNumber(section.downspoutQty),
    0
  );

  const endCaps = deriveEndCapsFromSections(
    sections.map((section) => ({
      sides: section.sides,
      length: section.length,
      height: section.height,
      downspoutQty: section.downspoutQty,
    }))
  );

  const endCapsPerSide = (endCaps?.groups || []).reduce(
    (sum, group) => sum + toNonNegativeNumber(group?.value),
    0
  );

  return {
    gutterColor: dominantColor(sections, "gutterColor"),
    downspoutColor: dominantColor(sections, "downspoutColor"),
    totalGutterFt,
    totalDownspoutFt,
    totalDownspoutQty,
    rightEndCapsQty: endCapsPerSide,
    leftEndCapsQty: endCapsPerSide,
  };
};

export function calculateMaterials(projectData = {}) {
  const derived = deriveMetricsFromSections(projectData.sections);

  const kStyleGutterColor =
    pickFirstText(projectData.gutterColor, derived.gutterColor) || "--";

  const resolvedDownspoutColor =
    pickFirstText(projectData.downspoutColor, derived.downspoutColor, kStyleGutterColor) || "--";

  const totalGutterFt = pickPreferredNumber(projectData.totalGutterFt, derived.totalGutterFt);
  const totalDownspoutFt = pickPreferredNumber(
    projectData.totalDownspoutFt,
    derived.totalDownspoutFt
  );
  const totalDownspoutQty = pickPreferredNumber(
    projectData.totalDownspoutQty,
    derived.totalDownspoutQty
  );
  const rightEndCapsQty = pickPreferredNumber(
    projectData.rightEndCapsQty,
    derived.rightEndCapsQty
  );
  const leftEndCapsQty = pickPreferredNumber(
    projectData.leftEndCapsQty,
    derived.leftEndCapsQty
  );

  const zipScrewsQty = toNonNegativeNumber(projectData.zipScrewsQty);
  const sprayPaintQty = toNonNegativeNumber(projectData.sprayPaintQty);
  const boxScrewsQty = toNonNegativeNumber(projectData.boxScrewsQty);

  const gutterCoilTotalFt = totalGutterFt + GUTTER_COIL_EXTRA_FT;
  const gutterCoilTotalLbs = gutterCoilTotalFt * GUTTER_COIL_LBS_PER_FT;
  const hiddenHangersQty = ceilNonNegative(
    gutterCoilTotalFt / HIDDEN_HANGERS_DIVISOR + HIDDEN_HANGERS_BASE
  );

  const downpipeQty = ceilNonNegative(totalDownspoutFt / DOWNPIPE_LENGTH_FT);
  const onePieceOffsetQty = ceilNonNegative(totalDownspoutQty);
  const elbowQty = onePieceOffsetQty;

  const totalEndcaps = rightEndCapsQty + leftEndCapsQty;
  const internalScrews =
    onePieceOffsetQty * INTERNAL_SCREWS_PER_OFFSET + elbowQty * INTERNAL_SCREWS_PER_ELBOW;

  return {
    gutterCoil: {
      totalFt: gutterCoilTotalFt,
      totalLbs: gutterCoilTotalLbs,
      color: kStyleGutterColor,
    },
    endCaps: {
      right: {
        qty: rightEndCapsQty,
        color: kStyleGutterColor,
      },
      left: {
        qty: leftEndCapsQty,
        color: kStyleGutterColor,
      },
    },
    zipScrews: {
      qty: zipScrewsQty,
      color: kStyleGutterColor,
    },
    downpipe: {
      qty: downpipeQty,
      color: kStyleGutterColor,
    },
    onePieceOffset: {
      qty: onePieceOffsetQty,
      color: kStyleGutterColor,
    },
    elbow: {
      qty: elbowQty,
      color: kStyleGutterColor,
    },
    sprayPaint: {
      qty: sprayPaintQty,
      color: kStyleGutterColor,
    },
    internal: {
      totalDownspouts: totalDownspoutQty,
      totalEndcaps,
      rectangularOutlets: elbowQty,
      internalScrews,
      hiddenHangers: hiddenHangersQty,
      boxScrews: boxScrewsQty,
    },
    colors: {
      kStyleGutterColor,
      downspoutColor: resolvedDownspoutColor,
    },
    source: {
      totalGutterFt,
      totalDownspoutFt,
      totalDownspoutQty,
      rightEndCapsQty,
      leftEndCapsQty,
    },
  };
}
