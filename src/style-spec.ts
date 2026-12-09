import reference from "@maplibre/maplibre-gl-style-spec/src/reference/v8.json"
import type { latest as RuntimeSpec } from "@maplibre/maplibre-gl-style-spec"
// The distributed runtime schema omits documentation; use the reference from the same package.
export default reference as unknown as typeof RuntimeSpec
