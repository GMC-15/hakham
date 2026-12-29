export interface ChallengeDef {
  id: number
  start: string
  end: string
  name: string
  targetCount: number
  description: string
  /** El reto involucra compartir texto o la app: muestra botón Compartir. */
  share: boolean
}

export const CHALLENGES_2027: ChallengeDef[] = [
  { id: 1, start: '2027-01-01', end: '2027-01-14', name: 'Palabra compartida', targetCount: 14, description: 'Comparte cada día un versículo con un amigo o grupo.', share: true },
  { id: 2, start: '2027-01-15', end: '2027-01-28', name: 'Lectura en compañía', targetCount: 3, description: 'Lee un pasaje con un amigo y comenten lo que más les llamó la atención.', share: false },
  { id: 3, start: '2027-01-29', end: '2027-02-11', name: 'Comparte Hakham', targetCount: 3, description: 'Recomienda Hakham a 3 amigos para leer la Biblia juntos este año.', share: true },
  { id: 4, start: '2027-02-12', end: '2027-02-25', name: 'Intercesión constante', targetCount: 7, description: 'Ora durante una semana por un amigo que pase un momento difícil.', share: false },
  { id: 5, start: '2027-02-26', end: '2027-03-11', name: 'Salmo en voz alta', targetCount: 5, description: 'Lee un salmo en voz alta y escribe una frase que resuene contigo.', share: false },
  { id: 6, start: '2027-03-12', end: '2027-03-25', name: 'Palabra de ánimo', targetCount: 4, description: 'Envía un pasaje de consuelo a alguien que necesite aliento.', share: true },
  { id: 7, start: '2027-03-26', end: '2027-04-08', name: 'Gratitud escrita', targetCount: 7, description: 'Registra un motivo de gratitud al terminar tu lectura diaria.', share: false },
  { id: 8, start: '2027-04-09', end: '2027-04-22', name: 'Proverbio práctico', targetCount: 5, description: 'Elige un proverbio y ponlo en práctica durante el día.', share: false },
  { id: 9, start: '2027-04-23', end: '2027-05-06', name: 'Llamada de oración', targetCount: 2, description: 'Ora por teléfono o en persona con alguien de tu comunidad.', share: false },
  { id: 10, start: '2027-05-07', end: '2027-05-20', name: 'Versículo de memoria', targetCount: 2, description: 'Memoriza 2 versículos que te hayan hablado esta quincena.', share: false },
  { id: 11, start: '2027-05-21', end: '2027-06-03', name: 'Pregunta y escucha', targetCount: 3, description: 'Pregunta a un amigo cómo orar por él y ora en ese momento.', share: false },
  { id: 12, start: '2027-06-04', end: '2027-06-17', name: 'Evangelio compartido', targetCount: 3, description: 'Comparte una reflexión breve de los Evangelios.', share: true },
  { id: 13, start: '2027-06-18', end: '2027-07-01', name: 'Pausa sin pantallas', targetCount: 7, description: 'Lee tu pasaje diario antes de revisar redes sociales.', share: false },
  { id: 14, start: '2027-07-02', end: '2027-07-15', name: 'Familia en la Palabra', targetCount: 4, description: 'Comparte un texto bíblico en casa o en tu grupo familiar.', share: true },
  { id: 15, start: '2027-07-16', end: '2027-07-29', name: 'Nota con propósito', targetCount: 5, description: 'Guarda una nota o reflexión en el lector tras tu lectura.', share: false },
  { id: 16, start: '2027-07-30', end: '2027-08-12', name: 'Reconciliación y paz', targetCount: 2, description: 'Escribe una palabra de aprecio o paz a alguien cercano.', share: true },
  { id: 17, start: '2027-08-13', end: '2027-08-26', name: 'Resumen en una frase', targetCount: 7, description: 'Resume tu lectura diaria en una sola frase personal.', share: false },
  { id: 18, start: '2027-08-27', end: '2027-09-09', name: 'Cita favorita', targetCount: 3, description: 'Crea y comparte una tarjeta de versículo desde Hakham.', share: true },
  { id: 19, start: '2027-09-10', end: '2027-09-23', name: 'Reto del amigo lector', targetCount: 3, description: 'Lee el mismo capítulo con un amigo e intercambien notas.', share: false },
  { id: 20, start: '2027-09-24', end: '2027-10-07', name: 'Acción de gracias', targetCount: 3, description: 'Da gracias en oración por 3 respuestas recibidas este año.', share: false },
  { id: 21, start: '2027-10-08', end: '2027-10-21', name: 'Silencio y escucha', targetCount: 7, description: 'Dedica 5 minutos en silencio tras tu lectura diaria.', share: false },
  { id: 22, start: '2027-10-22', end: '2027-11-04', name: 'Generosidad diaria', targetCount: 3, description: 'Acompaña un texto bíblico con un gesto concreto de servicio.', share: true },
  { id: 23, start: '2027-11-05', end: '2027-11-18', name: 'Salmo para otro', targetCount: 4, description: 'Dedica y envía un salmo pensando en una persona.', share: true },
  { id: 24, start: '2027-11-19', end: '2027-12-02', name: 'Cierre de mes en oración', targetCount: 4, description: 'Ora por los motivos de tu comunidad este mes.', share: false },
  { id: 25, start: '2027-12-03', end: '2027-12-16', name: 'Testimonio del año', targetCount: 2, description: 'Comparte qué pasaje marcó más tu 2027.', share: true },
  { id: 26, start: '2027-12-17', end: '2027-12-31', name: 'Celebración de la Palabra', targetCount: 3, description: 'Invita a un amigo a empezar el plan bíblico el próximo año.', share: true },
]

export interface ActiveChallenge {
  challenge: ChallengeDef
  /** Antes del 2027-01-01: se muestra el #1 con etiqueta «Inicia 1 ene». */
  upcoming: boolean
}

export function activeChallengeForDate(dateKey: string): ActiveChallenge {
  if (dateKey < '2027-01-01') {
    return { challenge: CHALLENGES_2027[0], upcoming: true }
  }
  const found = CHALLENGES_2027.find((c) => dateKey >= c.start && dateKey <= c.end)
  if (found) return { challenge: found, upcoming: false }
  return { challenge: CHALLENGES_2027[CHALLENGES_2027.length - 1], upcoming: false }
}
