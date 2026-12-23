/** Subconjunto de SQLiteDatabase que necesitan las migraciones (facilita testear con un doble). */
export interface MigratableDb {
  execAsync(source: string): Promise<void>;
  getFirstAsync<T>(source: string): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

/**
 * Cada posición del array es una versión de esquema (índice 0 → v1).
 * Nunca edites una migración ya publicada: añade una nueva al final.
 */
export const MIGRATIONS: readonly string[] = [
  /* v1 */ `
  CREATE TABLE profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    sex TEXT NOT NULL CHECK (sex IN ('male','female')),
    age INTEGER NOT NULL,
    height_cm REAL NOT NULL,
    weight_kg REAL NOT NULL,
    activity_level TEXT NOT NULL
      CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
    goal TEXT NOT NULL CHECK (goal IN ('cut','maintain','bulk')),
    updated_at TEXT NOT NULL
  );

  CREATE TABLE foods (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK (source IN ('off','usda','custom')),
    source_id TEXT NOT NULL,
    barcode TEXT,
    name TEXT NOT NULL,
    brand TEXT,
    image_url TEXT,
    kcal_100g REAL NOT NULL,
    protein_100g REAL NOT NULL DEFAULT 0,
    carbs_100g REAL NOT NULL DEFAULT 0,
    fat_100g REAL NOT NULL DEFAULT 0,
    fiber_100g REAL,
    serving_g REAL,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    fetched_at TEXT NOT NULL,
    UNIQUE (source, source_id)
  );
  CREATE INDEX idx_foods_barcode ON foods(barcode);
  CREATE INDEX idx_foods_name ON foods(name);

  CREATE TABLE search_cache (
    cache_key TEXT PRIMARY KEY,
    food_ids TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );

  CREATE TABLE meal_entries (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    food_id TEXT NOT NULL REFERENCES foods(id),
    food_name TEXT NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    kcal REAL NOT NULL,
    protein_g REAL NOT NULL,
    carbs_g REAL NOT NULL,
    fat_g REAL NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_meal_entries_date ON meal_entries(date);

  CREATE TABLE exercises (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    muscle_group TEXT NOT NULL
  );

  CREATE TABLE workout_sessions (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    notes TEXT,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_sessions_date ON workout_sessions(date);

  CREATE TABLE workout_sets (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL REFERENCES exercises(id),
    set_index INTEGER NOT NULL,
    reps INTEGER NOT NULL CHECK (reps > 0),
    weight_kg REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_sets_session ON workout_sets(session_id);

  CREATE TABLE habits (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('boolean','quantity')),
    unit TEXT,
    daily_target REAL,
    sort_order INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE habit_logs (
    date TEXT NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habits(id),
    value REAL NOT NULL,
    PRIMARY KEY (date, habit_id)
  );

  INSERT INTO habits (id, label, kind, unit, daily_target, sort_order) VALUES
    ('water',    'Agua',               'quantity', 'ml',    2500, 1),
    ('steps',    'Pasos',              'quantity', 'pasos', 8000, 2),
    ('sleep',    'Sueño',              'quantity', 'h',     7,    3),
    ('creatine', 'Creatina tomada',    'boolean',  NULL,    NULL, 4),
    ('workout',  'Entreno completado', 'boolean',  NULL,    NULL, 5);
  `,

  /* v2: metadatos de la caché de búsquedas (búsquedas recientes y paginación offline) */ `
  ALTER TABLE search_cache ADD COLUMN source TEXT;
  ALTER TABLE search_cache ADD COLUMN query TEXT;
  ALTER TABLE search_cache ADD COLUMN page INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE search_cache ADD COLUMN has_more INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX idx_search_cache_recent ON search_cache(source, page, fetched_at);
  `,

  /* v3: entrenamientos (catálogo base, ejercicios propios y duración de la sesión) */ `
  ALTER TABLE exercises ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE workout_sessions ADD COLUMN started_at TEXT;
  ALTER TABLE workout_sessions ADD COLUMN finished_at TEXT;
  CREATE INDEX idx_sets_exercise ON workout_sets(exercise_id);
  CREATE INDEX idx_sessions_completed ON workout_sessions(completed, date);

  INSERT OR IGNORE INTO exercises (id, name, muscle_group) VALUES
    ('ex-bench',          'Press banca',                'chest'),
    ('ex-incline-db',     'Press inclinado mancuernas', 'chest'),
    ('ex-dips',           'Fondos',                     'chest'),
    ('ex-pushup',         'Flexiones',                  'chest'),
    ('ex-fly',            'Aperturas en polea',         'chest'),
    ('ex-deadlift',       'Peso muerto',                'back'),
    ('ex-pullup',         'Dominadas',                  'back'),
    ('ex-row',            'Remo con barra',             'back'),
    ('ex-lat-pulldown',   'Jalón al pecho',             'back'),
    ('ex-seated-row',     'Remo en polea baja',         'back'),
    ('ex-squat',          'Sentadilla',                 'legs'),
    ('ex-rdl',            'Peso muerto rumano',         'legs'),
    ('ex-leg-press',      'Prensa de piernas',          'legs'),
    ('ex-lunge',          'Zancadas',                   'legs'),
    ('ex-leg-curl',       'Curl femoral',               'legs'),
    ('ex-hip-thrust',     'Hip thrust',                 'legs'),
    ('ex-calf',           'Elevación de gemelos',       'legs'),
    ('ex-ohp',            'Press militar',              'shoulders'),
    ('ex-lateral-raise',  'Elevaciones laterales',      'shoulders'),
    ('ex-face-pull',      'Face pull',                  'shoulders'),
    ('ex-curl',           'Curl de bíceps',             'arms'),
    ('ex-hammer',         'Curl martillo',              'arms'),
    ('ex-triceps',        'Extensión de tríceps',       'arms'),
    ('ex-plank',          'Plancha',                    'core'),
    ('ex-crunch',         'Crunch en polea',            'core'),
    ('ex-hanging-raise',  'Elevación de piernas',       'core'),
    ('ex-run',            'Carrera (minutos)',          'cardio'),
    ('ex-bike',           'Bicicleta (minutos)',        'cardio');
  `,

  /* v4: marca los registros de hábitos de demo para poder quitarlos sin tocar los del usuario */ `
  ALTER TABLE habit_logs ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX idx_meal_entries_date_kcal ON meal_entries(date, kcal);
  `,

  /* v5 (app 1.1.0): porciones con unidad, alimentos propios archivables, recetas y copia de la receta en el diario.
     meal_entries se reconstruye (SQLite no permite quitar NOT NULL): ninguna tabla la referencia. */ `
  ALTER TABLE foods ADD COLUMN base_unit TEXT NOT NULL DEFAULT 'g' CHECK (base_unit IN ('g','ml'));
  ALTER TABLE foods ADD COLUMN serving_unit TEXT NOT NULL DEFAULT 'serving'
    CHECK (serving_unit IN ('serving','unit','scoop'));
  ALTER TABLE foods ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX idx_foods_source ON foods(source, archived);

  CREATE TABLE recipes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    servings REAL NOT NULL CHECK (servings > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_used_at TEXT
  );

  CREATE TABLE recipe_ingredients (
    id TEXT PRIMARY KEY,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    food_id TEXT NOT NULL REFERENCES foods(id),
    position INTEGER NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    amount REAL NOT NULL CHECK (amount > 0),
    unit TEXT NOT NULL CHECK (unit IN ('g','ml','serving','unit','scoop'))
  );
  CREATE INDEX idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id, position);
  CREATE INDEX idx_recipe_ingredients_food ON recipe_ingredients(food_id);

  CREATE TABLE meal_entries_v5 (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    food_id TEXT REFERENCES foods(id),
    food_name TEXT NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    base_unit TEXT NOT NULL DEFAULT 'g' CHECK (base_unit IN ('g','ml')),
    amount REAL,
    unit TEXT CHECK (unit IN ('g','ml','serving','unit','scoop')),
    kcal REAL NOT NULL,
    protein_g REAL NOT NULL,
    carbs_g REAL NOT NULL,
    fat_g REAL NOT NULL,
    recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
    snapshot TEXT,
    created_at TEXT NOT NULL,
    CHECK (food_id IS NOT NULL OR snapshot IS NOT NULL)
  );
  INSERT INTO meal_entries_v5
      (id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at)
    SELECT id, date, meal, food_id, food_name, grams, kcal, protein_g, carbs_g, fat_g, created_at
    FROM meal_entries;
  DROP TABLE meal_entries;
  ALTER TABLE meal_entries_v5 RENAME TO meal_entries;
  CREATE INDEX idx_meal_entries_date ON meal_entries(date);
  CREATE INDEX idx_meal_entries_date_kcal ON meal_entries(date, kcal);
  CREATE INDEX idx_meal_entries_food ON meal_entries(food_id);

  INSERT OR IGNORE INTO foods
      (id, source, source_id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, base_unit, serving_unit, fetched_at)
    VALUES ('custom:builtin-water', 'custom', 'builtin-water', 'Agua', 0, 0, 0, 0, 250, 'ml', 'serving', '2026-12-21T00:00:00.000Z');
  `,

  /* v6 (app 1.3.0): plan de comidas. Solo añade: no reconstruye tablas ni toca filas.
     En la aptitud dietética, NULL significa «no consta». El plan guarda referencias (si se borra una
     receta sale del plan); el diario sigue guardando su propia copia. */ `
  ALTER TABLE foods ADD COLUMN gluten_free INTEGER CHECK (gluten_free IN (0,1));
  ALTER TABLE foods ADD COLUMN lactose_free INTEGER CHECK (lactose_free IN (0,1));
  ALTER TABLE foods ADD COLUMN vegetarian INTEGER CHECK (vegetarian IN (0,1));
  ALTER TABLE recipes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE diet_prefs (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    goal TEXT CHECK (goal IN ('cut','maintain','bulk')),
    meals_per_day INTEGER NOT NULL CHECK (meals_per_day IN (3,4,5)),
    gluten_free INTEGER NOT NULL DEFAULT 0,
    lactose_free INTEGER NOT NULL DEFAULT 0,
    vegetarian INTEGER NOT NULL DEFAULT 0,
    variant INTEGER NOT NULL DEFAULT 0 CHECK (variant >= 0)
  );

  CREATE TABLE diet_plan_meals (
    slot TEXT PRIMARY KEY CHECK (slot IN ('breakfast','morning','lunch','afternoon','dinner')),
    position INTEGER NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE diet_plan_items (
    slot TEXT NOT NULL REFERENCES diet_plan_meals(slot) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('protein','carb','veg','fruit','fat','recipe')),
    food_id TEXT REFERENCES foods(id) ON DELETE CASCADE,
    recipe_id TEXT REFERENCES recipes(id) ON DELETE CASCADE,
    /* g o ml de un alimento; raciones de una receta. */
    quantity REAL NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (slot, position),
    CHECK ((food_id IS NULL) <> (recipe_id IS NULL))
  );
  CREATE INDEX idx_diet_plan_items_food ON diet_plan_items(food_id);
  CREATE INDEX idx_diet_plan_items_recipe ON diet_plan_items(recipe_id);
  `,

  /* v7 (app 1.4.0): progreso corporal, rutinas, ayuno, lista de la compra y fibra. Solo añade.
     La fibra de lo ya registrado se rellena únicamente si el alimento no ha cambiado desde entonces
     (mismas kcal para esa cantidad); si no, queda NULL, que significa «no consta». */ `
  ALTER TABLE profile ADD COLUMN measured_tdee REAL CHECK (measured_tdee BETWEEN 500 AND 10000);
  ALTER TABLE profile ADD COLUMN goal_weight_kg REAL CHECK (goal_weight_kg > 0);

  ALTER TABLE meal_entries ADD COLUMN fiber_g REAL CHECK (fiber_g >= 0);
  UPDATE meal_entries SET fiber_g = (
    SELECT ROUND(f.fiber_100g * meal_entries.grams / 100, 1) FROM foods f
    WHERE f.id = meal_entries.food_id AND ABS(f.kcal_100g * meal_entries.grams / 100 - meal_entries.kcal) <= 1
  ) WHERE food_id IS NOT NULL;

  CREATE TABLE body_logs (
    date TEXT PRIMARY KEY,
    weight_kg REAL CHECK (weight_kg > 0),
    waist_cm REAL CHECK (waist_cm > 0),
    hip_cm REAL CHECK (hip_cm > 0),
    chest_cm REAL CHECK (chest_cm > 0),
    arm_cm REAL CHECK (arm_cm > 0),
    thigh_cm REAL CHECK (thigh_cm > 0),
    is_demo INTEGER NOT NULL DEFAULT 0,
    CHECK (COALESCE(weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm) IS NOT NULL)
  );

  CREATE TABLE routines (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE routine_exercises (
    routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    exercise_id TEXT NOT NULL REFERENCES exercises(id),
    sets INTEGER NOT NULL CHECK (sets > 0),
    reps_min INTEGER NOT NULL CHECK (reps_min > 0),
    reps_max INTEGER NOT NULL CHECK (reps_max >= reps_min),
    PRIMARY KEY (routine_id, position)
  );
  ALTER TABLE workout_sessions ADD COLUMN routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL;

  CREATE TABLE fasts (
    id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    target_hours INTEGER NOT NULL CHECK (target_hours BETWEEN 1 AND 24)
  );
  /* Como mucho un ayuno en curso. */
  CREATE UNIQUE INDEX idx_fasts_active ON fasts(ended_at IS NULL) WHERE ended_at IS NULL;

  CREATE TABLE shopping_items (
    id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    food_id TEXT,
    group_key TEXT NOT NULL CHECK (group_key IN ('protein','carb','veg','fruit','fat','other')),
    quantity REAL,
    base_unit TEXT CHECK (base_unit IN ('g','ml')),
    pieces INTEGER,
    checked INTEGER NOT NULL DEFAULT 0,
    from_plan INTEGER NOT NULL DEFAULT 0
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

interface MigrateOptions {
  /** Se llama una sola vez, antes de tocar una base que ya tiene datos. */
  beforeUpgrade?: (fromVersion: number) => Promise<void>;
}

export async function migrate(db: MigratableDb, { beforeUpgrade }: MigrateOptions = {}): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  if (current > 0 && current < MIGRATIONS.length) await beforeUpgrade?.(current);

  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[v]);
      await db.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return MIGRATIONS.length;
}
