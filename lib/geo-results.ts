import type { GeoGeneration } from '../../src/lib/geo-artifact.ts';

/** Report acknowledged artifacts separately from original retained and unconfirmed output. */
export function geoResultLines(result: { geoGeneration?: GeoGeneration }): string[] {
  const value = result.geoGeneration;
  if (!value) { return []; }
  return [`Saved assets: ${value.artifactIds.length}`,
    ...value.retainedResultIds.map(id => `Retained original result: ${id}`),
    ...value.warnings.map(warning => `Incomplete stage: ${warning}`),
    ...(value.retainedResultIds.length || value.warnings.length ? ['Review saved work before generating again. Use: crumbless geo <brand> results'] : [])];
}
