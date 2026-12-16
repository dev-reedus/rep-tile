import { SEED_EXERCISES } from "./exercises.ts";

/** Short execution guide for a library exercise. Original RepTile text. */
export type HowTo = {
  description: { en: string; it: string };
  /** 3–4 cues: setup, movement, the most common fault. Same count per language. */
  cues: { en: string[]; it: string[] };
};

/** How-to text by seed slug. */
export const HOW_TO: Readonly<Record<string, HowTo>> = {
  "barbell-back-squat": {
    description: {
      en: "The classic lower-body lift: squat down with a bar on your upper back and stand back up.",
      it: "Il classico per le gambe: scendi in accosciata con il bilanciere sulla parte alta della schiena e risali.",
    },
    cues: {
      en: [
        "Bar on your upper back, hands just outside your shoulders",
        "Brace your core and break at hips and knees together",
        "Knees track over your toes, reach at least parallel",
        "Drive up through your whole foot, chest stays up",
      ],
      it: [
        "Bilanciere sui trapezi, mani appena fuori dalle spalle",
        "Addome contratto, piega anche e ginocchia insieme",
        "Ginocchia in linea con le punte, scendi almeno al parallelo",
        "Spingi con tutto il piede, petto in alto",
      ],
    },
  },
  "barbell-front-squat": {
    description: {
      en: "A squat with the bar resting on the front of your shoulders; it keeps you upright and works the quads hard.",
      it: "Squat con il bilanciere appoggiato davanti alle spalle: busto più dritto e quadricipiti più sollecitati.",
    },
    cues: {
      en: [
        "Bar on the front of your shoulders, elbows high",
        "Sit straight down between your heels",
        "Keep your torso upright and elbows up all the way",
        "Push up through mid-foot without tipping forward",
      ],
      it: [
        "Bilanciere sui deltoidi anteriori, gomiti alti",
        "Scendi dritto tra i talloni",
        "Busto eretto e gomiti alti per tutto il movimento",
        "Risali spingendo dal centro del piede senza sbilanciarti",
      ],
    },
  },
  "barbell-bench-press": {
    description: {
      en: "Lying on a flat bench, lower a barbell to your chest and press it back up.",
      it: "Sdraiato su una panca piana, porta il bilanciere al petto e spingilo di nuovo in alto.",
    },
    cues: {
      en: [
        "Eyes under the bar, feet flat on the floor",
        "Shoulder blades back and down, slight arch",
        "Lower the bar to mid-chest, elbows about 45°",
        "Press up and slightly back over your shoulders",
      ],
      it: [
        "Occhi sotto il bilanciere, piedi ben piantati a terra",
        "Scapole addotte e depresse, leggero arco",
        "Porta il bilanciere a metà petto, gomiti a circa 45°",
        "Spingi in alto e leggermente indietro, sopra le spalle",
      ],
    },
  },
  "incline-barbell-bench-press": {
    description: {
      en: "A bench press on a bench set at 30–45°, shifting the work toward the upper chest.",
      it: "Panca con lo schienale inclinato a 30–45°, che sposta il lavoro sulla parte alta del petto.",
    },
    cues: {
      en: [
        "Set the bench to 30–45°, shoulder blades pinched",
        "Lower the bar to your upper chest, below the collarbones",
        "Keep your wrists stacked over your elbows",
        "Press straight up, hips stay on the bench",
      ],
      it: [
        "Schienale a 30–45°, scapole addotte",
        "Porta il bilanciere al petto alto, sotto le clavicole",
        "Polsi allineati sopra i gomiti",
        "Spingi dritto in alto, glutei sempre sulla panca",
      ],
    },
  },
  "close-grip-bench-press": {
    description: {
      en: "A bench press with hands about shoulder-width apart, putting more of the load on the triceps.",
      it: "Panca piana con le mani alla larghezza delle spalle, per caricare di più i tricipiti.",
    },
    cues: {
      en: [
        "Hands shoulder-width apart, not touching",
        "Elbows close to your sides as you lower",
        "Touch the lower part of your chest",
        "Lock out by straightening your elbows",
      ],
      it: [
        "Mani alla larghezza delle spalle, non attaccate",
        "Gomiti vicini al corpo mentre scendi",
        "Tocca la parte bassa del petto",
        "Distendi completamente i gomiti in alto",
      ],
    },
  },
  "barbell-deadlift": {
    description: {
      en: "Lift a loaded barbell from the floor to standing, using your hips, legs and back together.",
      it: "Solleva il bilanciere da terra fino in piedi, usando insieme anche, gambe e schiena.",
    },
    cues: {
      en: [
        "Bar over mid-foot, shins close to the bar",
        "Flat back, chest up, pull the slack out of the bar",
        "Push the floor away, bar stays against your legs",
        "Stand tall with hips through, don't lean back",
      ],
      it: [
        "Bilanciere sopra il centro del piede, tibie vicine",
        "Schiena neutra, petto alto, metti in tensione il bilanciere",
        "Spingi via il pavimento, bilanciere a contatto con le gambe",
        "Estendi le anche in piedi, senza inclinarti indietro",
      ],
    },
  },
  "romanian-deadlift": {
    description: {
      en: "A hip hinge from standing: lower the bar along your legs and come back up, stretching the hamstrings.",
      it: "Piegamento sulle anche da in piedi: scendi lungo le gambe e risali, allungando i femorali.",
    },
    cues: {
      en: [
        "Start standing, knees soft and fixed",
        "Push your hips back, bar slides down your thighs",
        "Stop when your hamstrings are stretched, back flat",
        "Squeeze your glutes to stand back up",
      ],
      it: [
        "Parti in piedi, ginocchia leggermente flesse e ferme",
        "Spingi le anche indietro, il bilanciere scivola sulle cosce",
        "Fermati quando senti tirare i femorali, schiena neutra",
        "Contrai i glutei per tornare su",
      ],
    },
  },
  "overhead-press": {
    description: {
      en: "Standing, press a barbell from your shoulders to straight overhead.",
      it: "In piedi, spingi il bilanciere dalle spalle fino sopra la testa a braccia tese.",
    },
    cues: {
      en: [
        "Bar on your front shoulders, grip just outside them",
        "Squeeze glutes and abs, don't lean back",
        "Move your head back, press the bar straight up",
        "Finish with the bar over your mid-foot",
      ],
      it: [
        "Bilanciere sulle spalle, presa appena più larga",
        "Glutei e addome contratti, non inclinarti indietro",
        "Sposta la testa indietro e spingi dritto in alto",
        "Chiudi con il bilanciere sopra il centro del piede",
      ],
    },
  },
  "barbell-row": {
    description: {
      en: "Bent over at the hips, pull a barbell up to your lower ribs to train the whole back.",
      it: "Busto piegato in avanti, tira il bilanciere verso le costole basse per allenare tutta la schiena.",
    },
    cues: {
      en: [
        "Hinge forward to about 45°, back flat",
        "Pull the bar to your lower ribs",
        "Lead with your elbows, squeeze your shoulder blades",
        "Lower under control without standing up",
      ],
      it: [
        "Busto inclinato a circa 45°, schiena neutra",
        "Tira il bilanciere verso le costole basse",
        "Guida con i gomiti e stringi le scapole",
        "Scendi controllato senza raddrizzare il busto",
      ],
    },
  },
  "barbell-curl": {
    description: {
      en: "Standing, curl a barbell from your thighs to your shoulders by bending the elbows.",
      it: "In piedi, porta il bilanciere dalle cosce alle spalle piegando i gomiti.",
    },
    cues: {
      en: [
        "Underhand grip, shoulder-width",
        "Elbows pinned to your sides",
        "Curl up without swinging your body",
        "Lower slowly to full extension",
      ],
      it: [
        "Presa supina alla larghezza delle spalle",
        "Gomiti fermi lungo i fianchi",
        "Solleva senza dondolare con il corpo",
        "Scendi lentamente fino a braccia distese",
      ],
    },
  },
  "skull-crusher": {
    description: {
      en: "Lying on a bench, bend your elbows to lower a bar toward your forehead, then extend to work the triceps.",
      it: "Sdraiato su una panca, piega i gomiti portando il bilanciere verso la fronte e distendi per i tricipiti.",
    },
    cues: {
      en: [
        "Arms straight above your shoulders",
        "Bend only at the elbows, lower toward your forehead",
        "Keep elbows pointing up, not flaring out",
        "Extend back up without moving your upper arms",
      ],
      it: [
        "Braccia tese sopra le spalle",
        "Piega solo i gomiti, scendi verso la fronte",
        "Gomiti rivolti in alto, non aprirli",
        "Distendi le braccia tenendo fermi i gomiti",
      ],
    },
  },
  "hip-thrust": {
    description: {
      en: "Upper back on a bench, drive a barbell up with your hips; one of the best glute builders.",
      it: "Schiena appoggiata a una panca, spingi in alto il bilanciere con le anche: ottimo per i glutei.",
    },
    cues: {
      en: [
        "Upper back on the bench, bar over your hips",
        "Feet flat, shins vertical at the top",
        "Drive your hips up, chin tucked",
        "Squeeze your glutes at the top, don't arch your back",
      ],
      it: [
        "Parte alta della schiena sulla panca, bilanciere sulle anche",
        "Piedi a terra, tibie verticali in alto",
        "Spingi le anche in alto, mento verso il petto",
        "Stringi i glutei in alto senza inarcare la schiena",
      ],
    },
  },
  "dumbbell-bench-press": {
    description: {
      en: "A flat bench press with a dumbbell in each hand, allowing a deeper stretch and freer movement.",
      it: "Panca piana con un manubrio per mano, con più escursione e movimento libero.",
    },
    cues: {
      en: [
        "Kick the dumbbells up from your knees as you lie back",
        "Shoulder blades back, feet planted",
        "Lower to chest level, elbows about 45°",
        "Press up and slightly together",
      ],
      it: [
        "Porta i manubri in posizione dalle ginocchia mentre ti sdrai",
        "Scapole addotte, piedi ben piantati",
        "Scendi all'altezza del petto, gomiti a circa 45°",
        "Spingi in alto avvicinando leggermente i manubri",
      ],
    },
  },
  "incline-dumbbell-press": {
    description: {
      en: "A dumbbell press on an inclined bench, targeting the upper chest and front shoulders.",
      it: "Spinta con i manubri su panca inclinata, per la parte alta del petto e le spalle anteriori.",
    },
    cues: {
      en: [
        "Bench at 30–45°, dumbbells at upper chest",
        "Shoulder blades pinched, chest up",
        "Press up over your shoulders",
        "Lower slowly to a deep, controlled stretch",
      ],
      it: [
        "Panca a 30–45°, manubri all'altezza del petto alto",
        "Scapole addotte, petto in fuori",
        "Spingi in alto sopra le spalle",
        "Scendi lento fino a un allungamento controllato",
      ],
    },
  },
  "dumbbell-fly": {
    description: {
      en: "Lying on a bench, open your arms wide with dumbbells and bring them back together to stretch the chest.",
      it: "Sdraiato su una panca, apri le braccia con i manubri e richiudile per allungare e lavorare il petto.",
    },
    cues: {
      en: [
        "Start with dumbbells above your chest, palms facing",
        "Keep a slight, fixed bend in your elbows",
        "Open wide until you feel a chest stretch",
        "Bring them back up in a hugging arc",
      ],
      it: [
        "Parti con i manubri sopra il petto, palmi uno verso l'altro",
        "Gomiti leggermente piegati e fissi",
        "Apri fino a sentire allungare il petto",
        "Richiudi con un arco, come per abbracciare",
      ],
    },
  },
  "dumbbell-shoulder-press": {
    description: {
      en: "Seated on an upright bench, press two dumbbells from shoulder height to overhead.",
      it: "Seduto su una panca a schienale verticale, spingi due manubri dalle spalle fin sopra la testa.",
    },
    cues: {
      en: [
        "Dumbbells at shoulder height, palms forward",
        "Back against the pad, core tight",
        "Press up until your arms are straight",
        "Lower back to ear level under control",
      ],
      it: [
        "Manubri all'altezza delle spalle, palmi in avanti",
        "Schiena allo schienale, addome contratto",
        "Spingi in alto fino a braccia tese",
        "Torna all'altezza delle orecchie con controllo",
      ],
    },
  },
  "dumbbell-lateral-raise": {
    description: {
      en: "Raise dumbbells out to your sides up to shoulder height to build the side delts.",
      it: "Solleva i manubri lateralmente fino all'altezza delle spalle per i deltoidi laterali.",
    },
    cues: {
      en: [
        "Stand tall, slight bend in your elbows",
        "Raise out to the sides up to shoulder height",
        "Lead with your elbows, don't shrug",
        "Lower slowly, no swinging",
      ],
      it: [
        "In piedi, gomiti leggermente piegati",
        "Solleva lateralmente fino all'altezza delle spalle",
        "Guida con i gomiti, non alzare le spalle",
        "Scendi lento, senza slanci",
      ],
    },
  },
  "rear-delt-fly": {
    description: {
      en: "Bent forward, raise dumbbells out to the sides to work the rear shoulders and upper back.",
      it: "Busto piegato in avanti, apri i manubri lateralmente per i deltoidi posteriori e la parte alta della schiena.",
    },
    cues: {
      en: [
        "Hinge forward until your chest is nearly flat",
        "Arms hang down, slight bend in the elbows",
        "Raise out to the sides, thumbs down slightly",
        "Pause at the top, lower without swinging",
      ],
      it: [
        "Piega il busto quasi parallelo al pavimento",
        "Braccia verso il basso, gomiti leggermente piegati",
        "Apri lateralmente, pollici leggermente in basso",
        "Fermati in alto e scendi senza slanci",
      ],
    },
  },
  "dumbbell-row": {
    description: {
      en: "One hand and knee on a bench, pull a dumbbell up to your hip to work the lats and upper back.",
      it: "Una mano e un ginocchio sulla panca, tira il manubrio verso il fianco per dorsali e parte alta della schiena.",
    },
    cues: {
      en: [
        "Hand and knee on the bench, back flat",
        "Let the dumbbell hang straight down",
        "Pull it toward your hip, elbow close to your body",
        "Don't twist your torso to lift it",
      ],
      it: [
        "Mano e ginocchio sulla panca, schiena neutra",
        "Lascia il manubrio pendere verso il basso",
        "Tiralo verso il fianco, gomito vicino al corpo",
        "Non ruotare il busto per sollevarlo",
      ],
    },
  },
  "dumbbell-curl": {
    description: {
      en: "Curl a dumbbell in each hand from your thighs to your shoulders to work the biceps.",
      it: "Piega i gomiti portando un manubrio per mano dalle cosce alle spalle per i bicipiti.",
    },
    cues: {
      en: [
        "Stand tall, palms facing forward",
        "Elbows stay at your sides",
        "Curl up and squeeze at the top",
        "Lower slowly to straight arms",
      ],
      it: [
        "In piedi, palmi in avanti",
        "Gomiti fermi lungo i fianchi",
        "Solleva e contrai in alto",
        "Scendi lento fino a braccia distese",
      ],
    },
  },
  "hammer-curl": {
    description: {
      en: "A dumbbell curl with palms facing each other, working the biceps and forearms.",
      it: "Curl con i manubri e i palmi rivolti uno verso l'altro, per bicipiti e avambracci.",
    },
    cues: {
      en: [
        "Palms facing your body, thumbs up",
        "Elbows fixed at your sides",
        "Curl up without rotating your wrists",
        "Lower under control",
      ],
      it: [
        "Palmi verso il corpo, pollici in alto",
        "Gomiti fermi lungo i fianchi",
        "Solleva senza ruotare i polsi",
        "Scendi con controllo",
      ],
    },
  },
  "overhead-triceps-extension": {
    description: {
      en: "Holding a dumbbell overhead, lower it behind your head and extend your arms to work the triceps.",
      it: "Con un manubrio sopra la testa, portalo dietro la nuca e distendi le braccia per i tricipiti.",
    },
    cues: {
      en: [
        "Hold one dumbbell overhead with both hands",
        "Elbows point forward, close to your head",
        "Lower behind your head for a deep stretch",
        "Extend up without arching your back",
      ],
      it: [
        "Tieni un manubrio sopra la testa con entrambe le mani",
        "Gomiti in avanti, vicini alla testa",
        "Scendi dietro la nuca allungando bene",
        "Distendi in alto senza inarcare la schiena",
      ],
    },
  },
  "goblet-squat": {
    description: {
      en: "A squat holding one dumbbell or kettlebell at your chest; easy to learn and great for depth.",
      it: "Squat tenendo un manubrio o un kettlebell al petto: facile da imparare e ottimo per la profondità.",
    },
    cues: {
      en: [
        "Hold the weight at your chest, elbows down",
        "Feet a bit wider than your hips",
        "Sit down between your knees, chest up",
        "Stand up through your whole foot",
      ],
      it: [
        "Tieni il peso al petto, gomiti verso il basso",
        "Piedi poco più larghi delle anche",
        "Scendi tra le ginocchia, petto alto",
        "Risali spingendo con tutto il piede",
      ],
    },
  },
  "dumbbell-lunge": {
    description: {
      en: "Holding dumbbells, step forward and lower your back knee toward the floor, then push back up.",
      it: "Con i manubri in mano, fai un passo avanti e scendi con il ginocchio dietro verso terra, poi risali.",
    },
    cues: {
      en: [
        "Dumbbells at your sides, stand tall",
        "Take a long step, both knees bend to about 90°",
        "Front knee stays over your foot",
        "Push off the front heel to come back",
      ],
      it: [
        "Manubri lungo i fianchi, busto eretto",
        "Passo lungo, entrambe le ginocchia a circa 90°",
        "Ginocchio davanti in linea con il piede",
        "Spingi dal tallone davanti per tornare",
      ],
    },
  },
  "bulgarian-split-squat": {
    description: {
      en: "A one-leg squat with your back foot raised on a bench; hard on the quads and glutes.",
      it: "Squat su una gamba con il piede dietro appoggiato su una panca: molto intenso per quadricipiti e glutei.",
    },
    cues: {
      en: [
        "Back foot on the bench, front foot well forward",
        "Lower straight down on the front leg",
        "Keep your front knee in line with your toes",
        "Drive up through the front foot",
      ],
      it: [
        "Piede dietro sulla panca, piede davanti ben avanti",
        "Scendi dritto sulla gamba davanti",
        "Ginocchio davanti in linea con le punte",
        "Risali spingendo con il piede davanti",
      ],
    },
  },
  "dumbbell-romanian-deadlift": {
    description: {
      en: "A Romanian deadlift with dumbbells: hinge at the hips to stretch and work the hamstrings and glutes.",
      it: "Stacco rumeno con i manubri: piegati sulle anche per allungare e lavorare femorali e glutei.",
    },
    cues: {
      en: [
        "Dumbbells in front of your thighs, knees soft",
        "Push your hips back, weights close to your legs",
        "Lower until your hamstrings stretch, back flat",
        "Drive your hips forward to stand",
      ],
      it: [
        "Manubri davanti alle cosce, ginocchia morbide",
        "Spingi le anche indietro, pesi vicini alle gambe",
        "Scendi finché tirano i femorali, schiena neutra",
        "Porta le anche avanti per tornare su",
      ],
    },
  },
  "dumbbell-shrug": {
    description: {
      en: "Holding dumbbells at your sides, lift your shoulders straight up toward your ears to work the traps.",
      it: "Con i manubri lungo i fianchi, alza le spalle verso le orecchie per i trapezi.",
    },
    cues: {
      en: [
        "Stand tall, dumbbells at your sides",
        "Lift your shoulders straight up",
        "Hold for a second at the top",
        "Don't roll your shoulders or bend your elbows",
      ],
      it: [
        "In piedi, manubri lungo i fianchi",
        "Alza le spalle dritte verso l'alto",
        "Mantieni la posizione un secondo in alto",
        "Non ruotare le spalle e non piegare i gomiti",
      ],
    },
  },
  "leg-press": {
    description: {
      en: "Seated in a machine, push a weighted platform away with your feet to train the legs.",
      it: "Seduto alla macchina, spingi la pedana con i piedi per allenare le gambe.",
    },
    cues: {
      en: [
        "Feet shoulder-width, mid-platform",
        "Lower until your knees are about 90°",
        "Keep your lower back on the pad",
        "Press up without locking your knees hard",
      ],
      it: [
        "Piedi alla larghezza delle spalle, al centro della pedana",
        "Scendi fino a ginocchia a circa 90°",
        "Zona lombare sempre appoggiata",
        "Spingi senza bloccare di colpo le ginocchia",
      ],
    },
  },
  "hack-squat": {
    description: {
      en: "A machine squat with your back against a sliding pad, focusing on the quads.",
      it: "Squat alla macchina con la schiena su uno schienale scorrevole, mirato ai quadricipiti.",
    },
    cues: {
      en: [
        "Back and shoulders flat on the pads",
        "Feet shoulder-width, mid-platform",
        "Lower deep with control",
        "Push up through your whole foot",
      ],
      it: [
        "Schiena e spalle ben appoggiate",
        "Piedi alla larghezza delle spalle, al centro della pedana",
        "Scendi in profondità con controllo",
        "Risali spingendo con tutto il piede",
      ],
    },
  },
  "leg-extension": {
    description: {
      en: "Seated in a machine, straighten your knees against a pad to isolate the quads.",
      it: "Seduto alla macchina, distendi le ginocchia contro il rullo per isolare i quadricipiti.",
    },
    cues: {
      en: [
        "Knees in line with the machine's pivot",
        "Pad on your lower shins",
        "Straighten your legs and squeeze at the top",
        "Lower slowly, don't let the weight drop",
      ],
      it: [
        "Ginocchia allineate al perno della macchina",
        "Rullo sulla parte bassa delle tibie",
        "Distendi le gambe e contrai in alto",
        "Scendi lento, non far cadere il peso",
      ],
    },
  },
  "lying-leg-curl": {
    description: {
      en: "Lying face down in a machine, bend your knees to curl a pad toward your glutes for the hamstrings.",
      it: "Prono alla macchina, piega le ginocchia portando il rullo verso i glutei per i femorali.",
    },
    cues: {
      en: [
        "Knees just off the bench edge, pad above your heels",
        "Hips pressed into the bench",
        "Curl the pad toward your glutes",
        "Lower slowly to almost straight",
      ],
      it: [
        "Ginocchia appena fuori dalla panca, rullo sopra i talloni",
        "Anche ben premute sulla panca",
        "Porta il rullo verso i glutei",
        "Scendi lento fino a gambe quasi tese",
      ],
    },
  },
  "seated-leg-curl": {
    description: {
      en: "Seated in a machine, bend your knees to pull a pad down and back to work the hamstrings.",
      it: "Seduto alla macchina, piega le ginocchia tirando il rullo in basso e indietro per i femorali.",
    },
    cues: {
      en: [
        "Knees in line with the pivot, thigh pad snug",
        "Pad just above your heels",
        "Pull down and back as far as you can",
        "Return slowly to straight legs",
      ],
      it: [
        "Ginocchia allineate al perno, cuscino ben fermo sulle cosce",
        "Rullo appena sopra i talloni",
        "Tira in basso e indietro più che puoi",
        "Torna lento a gambe distese",
      ],
    },
  },
  "standing-calf-raise": {
    description: {
      en: "In a standing calf machine, rise onto your toes to work the calves.",
      it: "Alla macchina per polpacci in piedi, sali sulle punte per allenare i polpacci.",
    },
    cues: {
      en: [
        "Shoulders under the pads, knees straight",
        "Balls of your feet on the edge, drop your heels to stretch",
        "Rise as high as you can onto your toes",
        "Pause at the top, no bouncing",
      ],
      it: [
        "Spalle sotto i cuscinetti, ginocchia distese",
        "Avampiede sul bordo, abbassa i talloni per allungare",
        "Sali sulle punte il più in alto possibile",
        "Fermati in alto, senza rimbalzi",
      ],
    },
  },
  "seated-calf-raise": {
    description: {
      en: "Seated with a pad on your knees, raise your heels to work the lower calf muscle.",
      it: "Seduto con il cuscino sulle ginocchia, alza i talloni per lavorare la parte bassa del polpaccio.",
    },
    cues: {
      en: [
        "Pad on your lower thighs, balls of feet on the plate",
        "Drop your heels for a deep stretch",
        "Push up onto your toes and squeeze",
        "Move slowly through the full range",
      ],
      it: [
        "Cuscino sulle cosce, avampiede sulla pedana",
        "Abbassa i talloni per allungare a fondo",
        "Sali sulle punte e contrai",
        "Movimento lento su tutta l'escursione",
      ],
    },
  },
  "machine-chest-press": {
    description: {
      en: "Seated in a machine, push the handles forward to work the chest on a fixed path.",
      it: "Seduto alla macchina, spingi le maniglie in avanti per lavorare il petto su una traiettoria guidata.",
    },
    cues: {
      en: [
        "Seat so the handles are at mid-chest",
        "Shoulder blades back against the pad",
        "Press forward until your arms are straight",
        "Return slowly until you feel a chest stretch",
      ],
      it: [
        "Regola il sedile: maniglie a metà petto",
        "Scapole addotte contro lo schienale",
        "Spingi in avanti fino a braccia tese",
        "Torna lento fino a sentire allungare il petto",
      ],
    },
  },
  "pec-deck": {
    description: {
      en: "Seated in a machine, bring the arms together in front of you to isolate the chest.",
      it: "Seduto alla macchina, chiudi le braccia davanti a te per isolare il petto.",
    },
    cues: {
      en: [
        "Handles at chest height, back on the pad",
        "Slight bend in your elbows, kept fixed",
        "Bring your hands together and squeeze",
        "Open slowly to a comfortable stretch",
      ],
      it: [
        "Maniglie all'altezza del petto, schiena appoggiata",
        "Gomiti leggermente piegati e fissi",
        "Chiudi le mani davanti e contrai",
        "Riapri lento fino a un allungamento comodo",
      ],
    },
  },
  "machine-shoulder-press": {
    description: {
      en: "Seated in a machine, press the handles overhead to work the shoulders on a fixed path.",
      it: "Seduto alla macchina, spingi le maniglie sopra la testa per le spalle su una traiettoria guidata.",
    },
    cues: {
      en: [
        "Seat so the handles start at shoulder height",
        "Back flat against the pad",
        "Press up until your arms are straight",
        "Lower under control to shoulder level",
      ],
      it: [
        "Regola il sedile: maniglie all'altezza delle spalle",
        "Schiena ben appoggiata",
        "Spingi in alto fino a braccia tese",
        "Scendi con controllo fino alle spalle",
      ],
    },
  },
  "hip-adduction": {
    description: {
      en: "Seated in a machine, squeeze your legs together against the pads to work the inner thighs.",
      it: "Seduto alla macchina, chiudi le gambe contro i cuscini per lavorare l'interno coscia.",
    },
    cues: {
      en: [
        "Sit back, pads on your inner knees",
        "Squeeze your legs together",
        "Pause when the pads meet",
        "Open slowly, don't let the weight pull you",
      ],
      it: [
        "Schiena appoggiata, cuscini all'interno delle ginocchia",
        "Chiudi le gambe",
        "Fermati quando i cuscini si toccano",
        "Riapri lento, senza farti tirare dal peso",
      ],
    },
  },
  "hip-abduction": {
    description: {
      en: "Seated in a machine, push your knees apart against the pads to work the outer hips and glutes.",
      it: "Seduto alla macchina, apri le ginocchia contro i cuscini per l'esterno delle anche e i glutei.",
    },
    cues: {
      en: [
        "Sit back, pads on your outer knees",
        "Push your knees apart as far as you can",
        "Pause and squeeze at the widest point",
        "Close slowly under control",
      ],
      it: [
        "Schiena appoggiata, cuscini all'esterno delle ginocchia",
        "Apri le ginocchia più che puoi",
        "Fermati e contrai nel punto più aperto",
        "Richiudi lento con controllo",
      ],
    },
  },
  "lat-pulldown": {
    description: {
      en: "Seated at a cable station, pull a wide bar down to your upper chest to work the lats.",
      it: "Seduto al cavo, tira una barra larga verso la parte alta del petto per lavorare i dorsali.",
    },
    cues: {
      en: [
        "Thighs under the pads, grip wider than shoulders",
        "Lean back slightly, chest up",
        "Pull the bar to your upper chest, elbows down",
        "Let it rise slowly to full stretch",
      ],
      it: [
        "Cosce sotto i cuscini, presa più larga delle spalle",
        "Busto leggermente indietro, petto in fuori",
        "Tira la barra al petto alto, gomiti verso il basso",
        "Lasciala risalire lenta fino ad allungare",
      ],
    },
  },
  "seated-cable-row": {
    description: {
      en: "Seated at a cable, pull a handle toward your stomach to work the middle back.",
      it: "Seduto al cavo, tira la maniglia verso l'addome per la parte centrale della schiena.",
    },
    cues: {
      en: [
        "Feet on the plate, knees slightly bent",
        "Sit tall, chest up",
        "Pull to your stomach, squeeze your shoulder blades",
        "Reach forward slowly without rounding your back",
      ],
      it: [
        "Piedi sulla pedana, ginocchia leggermente piegate",
        "Busto eretto, petto in fuori",
        "Tira verso l'addome e stringi le scapole",
        "Torna avanti lento senza curvare la schiena",
      ],
    },
  },
  "triceps-pushdown": {
    description: {
      en: "Standing at a high cable, push a bar or rope down by straightening your elbows.",
      it: "In piedi al cavo alto, spingi in basso la barra o la corda distendendo i gomiti.",
    },
    cues: {
      en: [
        "Elbows tucked at your sides",
        "Push down until your arms are straight",
        "Squeeze your triceps at the bottom",
        "Let the bar rise until your elbows reach 90°",
      ],
      it: [
        "Gomiti fermi lungo i fianchi",
        "Spingi in basso fino a braccia tese",
        "Contrai i tricipiti in basso",
        "Lascia risalire la barra fino a gomiti a 90°",
      ],
    },
  },
  "cable-fly": {
    description: {
      en: "Standing between two cables, bring the handles together in front of your chest.",
      it: "In piedi tra due cavi, porta le maniglie una verso l'altra davanti al petto.",
    },
    cues: {
      en: [
        "Step forward, staggered stance, chest up",
        "Slight bend in your elbows, kept fixed",
        "Bring your hands together in a wide arc",
        "Open slowly to a chest stretch",
      ],
      it: [
        "Un passo avanti, piedi sfalsati, petto in fuori",
        "Gomiti leggermente piegati e fissi",
        "Avvicina le mani con un arco ampio",
        "Riapri lento fino ad allungare il petto",
      ],
    },
  },
  "face-pull": {
    description: {
      en: "Pull a rope from a cable at face height toward your face to work the rear shoulders and upper back.",
      it: "Tira una corda dal cavo all'altezza del viso verso di te, per deltoidi posteriori e parte alta della schiena.",
    },
    cues: {
      en: [
        "Cable at face height, rope in both hands",
        "Pull toward your face, elbows high",
        "Pull the rope apart at the end",
        "Return slowly, shoulders stay down",
      ],
      it: [
        "Cavo all'altezza del viso, corda con entrambe le mani",
        "Tira verso il viso, gomiti alti",
        "Allarga la corda alla fine del movimento",
        "Torna lento, spalle basse",
      ],
    },
  },
  "cable-crunch": {
    description: {
      en: "Kneeling at a high cable, curl your torso down against the weight to work the abs.",
      it: "In ginocchio al cavo alto, fletti il busto verso il basso contro il peso per gli addominali.",
    },
    cues: {
      en: [
        "Kneel, rope held beside your head",
        "Keep your hips still",
        "Curl your ribs toward your hips",
        "Return slowly without letting the weight lift you",
      ],
      it: [
        "In ginocchio, corda ai lati della testa",
        "Anche ferme",
        "Avvicina le costole al bacino",
        "Torna lento senza farti sollevare dal peso",
      ],
    },
  },
  "cable-lateral-raise": {
    description: {
      en: "Raise a low cable handle out to the side to work the side shoulder with steady tension.",
      it: "Solleva lateralmente la maniglia del cavo basso per il deltoide laterale con tensione costante.",
    },
    cues: {
      en: [
        "Stand side-on, handle in the far hand",
        "Slight bend in the elbow",
        "Raise out to shoulder height",
        "Lower slowly across your body",
      ],
      it: [
        "Di fianco al cavo, maniglia nella mano lontana",
        "Gomito leggermente piegato",
        "Solleva lateralmente fino alla spalla",
        "Scendi lento davanti al corpo",
      ],
    },
  },
  "cable-curl": {
    description: {
      en: "Standing at a low cable, curl a bar up toward your shoulders to work the biceps.",
      it: "In piedi al cavo basso, porta la barra verso le spalle piegando i gomiti per i bicipiti.",
    },
    cues: {
      en: [
        "Underhand grip, step back a little",
        "Elbows pinned to your sides",
        "Curl up and squeeze at the top",
        "Lower slowly to straight arms",
      ],
      it: [
        "Presa supina, un piccolo passo indietro",
        "Gomiti fermi lungo i fianchi",
        "Solleva e contrai in alto",
        "Scendi lento fino a braccia distese",
      ],
    },
  },
  "pull-up": {
    description: {
      en: "Hanging from a bar with palms facing away, pull yourself up until your chin clears the bar.",
      it: "Appeso alla sbarra con i palmi in avanti, tirati su finché il mento supera la sbarra.",
    },
    cues: {
      en: [
        "Overhand grip, a bit wider than shoulders",
        "Start from a full hang, shoulders engaged",
        "Pull your elbows down to your sides",
        "Chin over the bar, then lower all the way",
      ],
      it: [
        "Presa prona, poco più larga delle spalle",
        "Parti da braccia tese, spalle attive",
        "Porta i gomiti verso i fianchi",
        "Mento sopra la sbarra, poi scendi completamente",
      ],
    },
  },
  "chin-up": {
    description: {
      en: "Hanging from a bar with palms facing you, pull up until your chin clears the bar; more biceps involved.",
      it: "Appeso alla sbarra con i palmi verso di te, tirati su fino al mento sopra la sbarra: più bicipiti.",
    },
    cues: {
      en: [
        "Underhand grip, shoulder-width",
        "Start from a full hang",
        "Pull your chest toward the bar",
        "Lower slowly to straight arms",
      ],
      it: [
        "Presa supina alla larghezza delle spalle",
        "Parti da braccia tese",
        "Porta il petto verso la sbarra",
        "Scendi lento fino a braccia distese",
      ],
    },
  },
  dip: {
    description: {
      en: "Supporting yourself on parallel bars, lower your body by bending your elbows and press back up.",
      it: "In appoggio sulle parallele, scendi piegando i gomiti e risali spingendo.",
    },
    cues: {
      en: [
        "Start with straight arms, shoulders down",
        "Lean slightly forward for more chest",
        "Lower until your upper arms are about level",
        "Press up to straight arms",
      ],
      it: [
        "Parti a braccia tese, spalle basse",
        "Inclinati un po' in avanti per lavorare di più il petto",
        "Scendi fino a braccia circa parallele al pavimento",
        "Risali fino a braccia tese",
      ],
    },
  },
  "push-up": {
    description: {
      en: "From a plank on your hands, lower your chest to the floor and push back up.",
      it: "In posizione di plank sulle mani, porta il petto verso terra e spingi per risalire.",
    },
    cues: {
      en: [
        "Hands a bit wider than shoulders",
        "Body in a straight line, glutes tight",
        "Lower your chest near the floor, elbows about 45°",
        "Push the floor away to straight arms",
      ],
      it: [
        "Mani poco più larghe delle spalle",
        "Corpo in linea retta, glutei contratti",
        "Porta il petto vicino a terra, gomiti a circa 45°",
        "Spingi via il pavimento fino a braccia tese",
      ],
    },
  },
  "inverted-row": {
    description: {
      en: "Hanging under a low bar with straight body, pull your chest up to the bar.",
      it: "Sotto una sbarra bassa con il corpo teso, tira il petto verso la sbarra.",
    },
    cues: {
      en: [
        "Hang under the bar, heels on the floor",
        "Body straight from head to heels",
        "Pull your chest to the bar, squeeze your shoulder blades",
        "Lower until your arms are straight",
      ],
      it: [
        "Appeso sotto la sbarra, talloni a terra",
        "Corpo in linea dalla testa ai talloni",
        "Porta il petto alla sbarra e stringi le scapole",
        "Scendi fino a braccia tese",
      ],
    },
  },
  "hanging-leg-raise": {
    description: {
      en: "Hanging from a bar, raise your legs in front of you to work the abs and hip flexors.",
      it: "Appeso alla sbarra, solleva le gambe davanti a te per addominali e flessori dell'anca.",
    },
    cues: {
      en: [
        "Hang with straight arms, shoulders engaged",
        "Raise your legs without swinging",
        "Tilt your pelvis up at the top",
        "Lower slowly under control",
      ],
      it: [
        "Appeso a braccia tese, spalle attive",
        "Solleva le gambe senza oscillare",
        "In cima porta il bacino in retroversione",
        "Scendi lento con controllo",
      ],
    },
  },
  crunch: {
    description: {
      en: "Lying on your back with knees bent, curl your shoulders off the floor to work the abs.",
      it: "Supino con le ginocchia piegate, solleva le spalle da terra arrotolando il busto per gli addominali.",
    },
    cues: {
      en: [
        "Knees bent, feet flat on the floor",
        "Hands light by your head, don't pull your neck",
        "Curl your ribs toward your hips",
        "Lower slowly to the floor",
      ],
      it: [
        "Ginocchia piegate, piedi a terra",
        "Mani leggere vicino alla testa, non tirare il collo",
        "Avvicina le costole al bacino",
        "Torna giù lentamente",
      ],
    },
  },
  "back-extension": {
    description: {
      en: "On a back-extension bench, bend forward at the hips and lift your torso back up.",
      it: "Sulla panca per iperestensioni, piegati in avanti dalle anche e risali con il busto.",
    },
    cues: {
      en: [
        "Pad just below your hips, feet locked in",
        "Lower your torso by bending at the hips",
        "Rise until your body is in a straight line",
        "Don't overarch at the top",
      ],
      it: [
        "Cuscino appena sotto le anche, piedi bloccati",
        "Scendi con il busto piegandoti dalle anche",
        "Risali fino ad avere il corpo in linea",
        "Non inarcarti troppo in alto",
      ],
    },
  },
  "kettlebell-swing": {
    description: {
      en: "Swing a kettlebell from between your legs to chest height with a fast hip drive.",
      it: "Fai oscillare il kettlebell da in mezzo alle gambe fino al petto con una spinta veloce delle anche.",
    },
    cues: {
      en: [
        "Feet a bit wider than hips, kettlebell in front",
        "Hike it back between your legs, back flat",
        "Snap your hips forward to float it to chest height",
        "Arms just guide it, the hips do the work",
      ],
      it: [
        "Piedi poco più larghi delle anche, kettlebell davanti",
        "Portalo indietro tra le gambe, schiena neutra",
        "Spingi le anche in avanti e portalo al petto",
        "Le braccia guidano, il lavoro lo fanno le anche",
      ],
    },
  },
};

const SLUG_BY_ID: ReadonlyMap<string, string> = new Map(
  SEED_EXERCISES.map((e) => [e.id, e.slug]),
);

/** The how-to of a library exercise, by seed id; undefined for custom exercises. */
export function howToFor(exerciseId: string): HowTo | undefined {
  const slug = SLUG_BY_ID.get(exerciseId);
  return slug === undefined ? undefined : HOW_TO[slug];
}
