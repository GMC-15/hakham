export interface DailyVerseEntry {
  bookId: number
  bookName: string
  chapter: number
  verse: number
  /** Texto de respaldo Reina-Valera 1909 (dominio público). */
  fallbackText: string
  /** Respaldo en EN/PT/FR/HT por entrada (ver dailyVersesMultilang.ts). */
  fallbackByLang?: Partial<Record<'en' | 'pt' | 'fr' | 'ht', string>>
}

export function dailyVerseLabel(entry: DailyVerseEntry): string {
  return `${entry.bookName} ${entry.chapter}:${entry.verse}`
}

/**
 * Referencias curadas para el Versículo del día. El texto se busca primero
 * en la Biblia instalada del usuario; si no existe, se usa el respaldo
 * de dominio público de cada entrada (sin biblias con derechos en el repo).
 */
export const DAILY_VERSES: DailyVerseEntry[] = [
  { bookId: 1, bookName: 'Génesis', chapter: 1, verse: 1, fallbackText: 'En el principio creó Dios los cielos y la tierra.' },
  { bookId: 5, bookName: 'Deuteronomio', chapter: 31, verse: 8, fallbackText: 'Jehová va delante de ti; él estará contigo, no te dejará, ni te desamparará: no temas ni te intimides.' },
  { bookId: 6, bookName: 'Josué', chapter: 1, verse: 9, fallbackText: 'Mira que te mando que te esfuerces y seas valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo en dondequiera que fueres.' },
  { bookId: 9, bookName: '1 Samuel', chapter: 16, verse: 7, fallbackText: 'Dios no mira lo que mira el hombre; pues el hombre mira lo que está delante de sus ojos, pero Jehová mira el corazón.' },
  { bookId: 14, bookName: '2 Crónicas', chapter: 7, verse: 14, fallbackText: 'Si se humillare mi pueblo, sobre los cuales mi nombre es invocado, y oraren, y buscaren mi rostro, y se convirtieren de sus malos caminos; entonces yo oiré desde los cielos.' },
  { bookId: 19, bookName: 'Salmos', chapter: 19, verse: 1, fallbackText: 'Los cielos cuentan la gloria de Dios, y el firmamento anuncia la obra de sus manos.' },
  { bookId: 19, bookName: 'Salmos', chapter: 23, verse: 1, fallbackText: 'Jehová es mi pastor; nada me faltará.' },
  { bookId: 19, bookName: 'Salmos', chapter: 27, verse: 1, fallbackText: 'Jehová es mi luz y mi salvación; ¿a quién temeré?' },
  { bookId: 19, bookName: 'Salmos', chapter: 34, verse: 8, fallbackText: 'Gustad, y ved que es bueno Jehová: dichoso el hombre que confía en él.' },
  { bookId: 19, bookName: 'Salmos', chapter: 37, verse: 5, fallbackText: 'Encomienda a Jehová tu camino, y espera en él; y él hará.' },
  { bookId: 19, bookName: 'Salmos', chapter: 46, verse: 10, fallbackText: 'Estad quietos, y conoced que yo soy Dios.' },
  { bookId: 19, bookName: 'Salmos', chapter: 90, verse: 12, fallbackText: 'Enséñanos de tal modo a contar nuestros días, que traigamos al corazón sabiduría.' },
  { bookId: 19, bookName: 'Salmos', chapter: 103, verse: 2, fallbackText: 'Bendice, alma mía, a Jehová, y no olvides ninguno de sus beneficios.' },
  { bookId: 19, bookName: 'Salmos', chapter: 119, verse: 105, fallbackText: 'Lámpara es a tus pies tu palabra, y lumbrera a mi camino.' },
  { bookId: 20, bookName: 'Proverbios', chapter: 3, verse: 5, fallbackText: 'Fíate de Jehová de todo tu corazón, y no te apoyes en tu propia prudencia.' },
  { bookId: 20, bookName: 'Proverbios', chapter: 16, verse: 3, fallbackText: 'Encomienda a Jehová tus obras, y tus pensamientos serán afirmados.' },
  { bookId: 21, bookName: 'Eclesiastés', chapter: 3, verse: 11, fallbackText: 'Todo lo hizo hermoso en su tiempo.' },
  { bookId: 23, bookName: 'Isaías', chapter: 40, verse: 31, fallbackText: 'Mas los que esperan a Jehová tendrán nuevas fuerzas; levantarán alas como las águilas; correrán, y no se cansarán; caminarán, y no se fatigarán.' },
  { bookId: 23, bookName: 'Isaías', chapter: 41, verse: 10, fallbackText: 'No temas, porque yo estoy contigo; no desmayes, porque yo soy tu Dios que te esfuerzo: siempre te ayudaré, siempre te sustentaré con la diestra de mi justicia.' },
  { bookId: 23, bookName: 'Isaías', chapter: 43, verse: 19, fallbackText: 'He aquí que yo hago cosa nueva; pronto saldrá a luz; ¿no la conoceréis?' },
  { bookId: 24, bookName: 'Jeremías', chapter: 29, verse: 11, fallbackText: 'Porque yo sé los pensamientos que tengo acerca de vosotros, dice Jehová, pensamientos de paz, y no de mal, para daros el fin que esperáis.' },
  { bookId: 33, bookName: 'Miqueas', chapter: 6, verse: 8, fallbackText: '¿Qué pide Jehová de ti? solamente hacer justicia, y amar misericordia, y humillarte ante tu Dios.' },
  { bookId: 40, bookName: 'Mateo', chapter: 6, verse: 33, fallbackText: 'Mas buscad primeramente el reino de Dios y su justicia, y todas estas cosas os serán añadidas.' },
  { bookId: 40, bookName: 'Mateo', chapter: 11, verse: 28, fallbackText: 'Venid a mí todos los que estáis trabajados y cargados, que yo os haré descansar.' },
  { bookId: 43, bookName: 'Juan', chapter: 1, verse: 1, fallbackText: 'En el principio era el Verbo, y el Verbo era con Dios, y el Verbo era Dios.' },
  { bookId: 43, bookName: 'Juan', chapter: 3, verse: 16, fallbackText: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.' },
  { bookId: 43, bookName: 'Juan', chapter: 10, verse: 10, fallbackText: 'Yo he venido para que tengan vida, y para que la tengan en abundancia.' },
  { bookId: 43, bookName: 'Juan', chapter: 14, verse: 6, fallbackText: 'Yo soy el camino, y la verdad, y la vida: nadie viene al Padre, sino por mí.' },
  { bookId: 43, bookName: 'Juan', chapter: 14, verse: 27, fallbackText: 'La paz os dejo, mi paz os doy: yo no os la doy como el mundo la da.' },
  { bookId: 43, bookName: 'Juan', chapter: 15, verse: 5, fallbackText: 'Yo soy la vid, vosotros los pámpanos: el que permanece en mí, y yo en él, éste lleva mucho fruto.' },
  { bookId: 43, bookName: 'Juan', chapter: 16, verse: 33, fallbackText: 'En el mundo tendréis aflicción: mas confiad, yo he vencido al mundo.' },
  { bookId: 45, bookName: 'Romanos', chapter: 8, verse: 28, fallbackText: 'Y sabemos que a los que aman a Dios, todas las cosas les ayudan a bien.' },
  { bookId: 45, bookName: 'Romanos', chapter: 12, verse: 2, fallbackText: 'No os conforméis a este siglo, mas transformaos por la renovación de vuestro entendimiento.' },
  { bookId: 45, bookName: 'Romanos', chapter: 15, verse: 13, fallbackText: 'Y el Dios de esperanza os llene de todo gozo y paz en el creer.' },
  { bookId: 46, bookName: '1 Corintios', chapter: 10, verse: 13, fallbackText: 'No os ha tomado tentación, sino humana: mas fiel es Dios, que no os dejará ser tentados más de lo que podéis.' },
  { bookId: 47, bookName: '2 Corintios', chapter: 5, verse: 7, fallbackText: 'Porque por fe andamos, no por vista.' },
  { bookId: 48, bookName: 'Gálatas', chapter: 5, verse: 22, fallbackText: 'Mas el fruto del Espíritu es amor, gozo, paz, tolerancia, benignidad, bondad, fe.' },
  { bookId: 49, bookName: 'Efesios', chapter: 3, verse: 20, fallbackText: 'Y a aquel que es poderoso para hacer todas las cosas mucho más abundantemente de lo que pedimos o entendemos.' },
  { bookId: 50, bookName: 'Filipenses', chapter: 4, verse: 13, fallbackText: 'Todo lo puedo en Cristo que me fortalece.' },
  { bookId: 51, bookName: 'Colosenses', chapter: 3, verse: 23, fallbackText: 'Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres.' },
  { bookId: 52, bookName: '1 Tesalonicenses', chapter: 5, verse: 18, fallbackText: 'Dad gracias en todo; porque ésta es la voluntad de Dios para con vosotros en Cristo Jesús.' },
  { bookId: 54, bookName: '2 Timoteo', chapter: 1, verse: 7, fallbackText: 'Porque no nos ha dado Dios el espíritu de temor, sino de potencia, y de amor, y de templanza.' },
  { bookId: 58, bookName: 'Hebreos', chapter: 11, verse: 1, fallbackText: 'Es, pues, la fe la sustancia de las cosas que se esperan, la demostración de las cosas que no se ven.' },
  { bookId: 58, bookName: 'Hebreos', chapter: 11, verse: 6, fallbackText: 'Sin fe es imposible agradar a Dios.' },
  { bookId: 58, bookName: 'Hebreos', chapter: 12, verse: 2, fallbackText: 'Puestos los ojos en Jesús, el autor y consumador de la fe.' },
  { bookId: 59, bookName: 'Santiago', chapter: 1, verse: 5, fallbackText: 'Y si alguno de vosotros tiene falta de sabiduría, pídala a Dios, el cual da a todos abundantemente y no zahiere.' },
  { bookId: 60, bookName: '1 Pedro', chapter: 5, verse: 7, fallbackText: 'Echando toda vuestra solicitud sobre él, porque él tiene cuidado de vosotros.' },
  { bookId: 62, bookName: '1 Juan', chapter: 4, verse: 8, fallbackText: 'El que no ama, no conoce a Dios; porque Dios es amor.' },
  { bookId: 66, bookName: 'Apocalipsis', chapter: 21, verse: 4, fallbackText: 'Y limpiará Dios toda lágrima de los ojos de ellos; y la muerte no será más.' },
]
