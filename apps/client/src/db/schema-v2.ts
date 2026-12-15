/** v2: each workout carries its own title (a routine's name, or a copied workout's). */
export const SCHEMA_V2: readonly string[] = [
  "ALTER TABLE workouts ADD COLUMN title TEXT",
];
