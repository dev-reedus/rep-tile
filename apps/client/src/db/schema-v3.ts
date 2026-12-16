/** v3: each exercise can remember its bar (value + unit, both or neither). */
export const SCHEMA_V3: readonly string[] = [
  "ALTER TABLE exercises ADD COLUMN bar_weight_value REAL",
  "ALTER TABLE exercises ADD COLUMN bar_weight_unit TEXT",
];
