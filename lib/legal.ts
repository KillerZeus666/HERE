/**
 * Textos legales de HERE: Política de Tratamiento de Datos (Ley 1581 de 2012 y Decreto 1074 de 2015,
 * que recoge el Decreto 1377 de 2013) y Términos de uso.
 *
 * ⚠️ Antes de publicar: completa RESPONSIBLE con los datos reales de la empresa (la ley exige
 * identificar al Responsable del Tratamiento con razón social, NIT, domicilio, correo y teléfono)
 * y haz que un abogado revise el texto.
 */
export const RESPONSIBLE = {
  name: "[Razón social de HERE]",
  nit: "[NIT]",
  address: "[Dirección], Colombia",
  email: "[correo de privacidad]",
  phone: "[teléfono]",
};

export const LEGAL_UPDATED = "12 de diciembre de 2026";

export type LegalDoc = "privacy" | "terms";
export interface LegalSection { title: string; body: string[] }

export const PRIVACY: LegalSection[] = [
  {
    title: "1. Quién trata tus datos",
    body: [
      `${RESPONSIBLE.name}, NIT ${RESPONSIBLE.nit}, con domicilio en ${RESPONSIBLE.address}, es la Responsable del Tratamiento de los datos personales que recoge HERE, conforme a la Ley Estatutaria 1581 de 2012, el Decreto 1074 de 2015 y las demás normas colombianas de protección de datos.`,
      `Para cualquier consulta o reclamo escríbenos a ${RESPONSIBLE.email} o llama al ${RESPONSIBLE.phone}.`,
    ],
  },
  {
    title: "2. Qué datos recogemos",
    body: [
      "Datos de cuenta: nombre, celular, correo, país y la foto o avatar que elijas.",
      "Datos de verificación de identidad: foto de tu documento y una selfie. Son datos sensibles (biométricos).",
      "Datos de viaje: origen, destino, placa y plataforma del vehículo, hora de inicio y fin, hora estimada de llegada y tu ubicación mientras el viaje está activo.",
      "Nivel de batería del celular durante un viaje activo, solo si le activas «Ver mi batería» a algún contacto. Lo ven solo esos contactos y se borra al terminar el viaje.",
      "Tu círculo de confianza: nombre, relación y WhatsApp de las personas que agregas. Al agregarlas declaras que te autorizaron a compartir esos datos con HERE.",
      "Reseñas de conductores que publicas.",
    ],
  },
  {
    title: "3. Ubicación: solo durante viajes activos",
    body: [
      "HERE usa tu ubicación únicamente mientras tienes un viaje activo: empieza al iniciarlo y se detiene al marcar «Ya llegué», al cerrar sesión o al eliminar tu cuenta. Nunca la registramos fuera de un viaje.",
      "Si permites la ubicación «Siempre», durante el viaje la seguimos compartiendo aunque bloquees la pantalla o uses otra app (en Android verás una notificación fija mientras tanto). Si no lo permites, solo la compartimos con HERE abierta.",
      "Durante el viaje la compartimos con tu círculo de confianza y, si activas una alerta, la incluimos en el mensaje de ayuda. Al terminar el viaje dejamos de leerla.",
      "Al elegir un lugar en el mapa podemos leer tu posición actual una sola vez para centrar el mapa; ese dato no se guarda.",
      "Puedes negar o retirar el permiso en los ajustes del teléfono. Sin él, HERE no puede compartir tu recorrido en vivo.",
    ],
  },
  {
    title: "4. Verificación de identidad y datos sensibles",
    body: [
      "HERE es una comunidad solo para mujeres. Para protegerla verificamos que cada cuenta corresponde a una persona real comparando tu documento con tu selfie.",
      "Las fotos de tu documento y tu selfie se usan solo para esa verificación, se guardan en un almacenamiento privado al que solo accede el equipo de verificación y nunca se muestran a otras usuarias ni se venden.",
      "Conforme a los artículos 5 y 6 de la Ley 1581, no estás obligada a entregar datos sensibles. Si decides no hacerlo, no podremos activar tu cuenta.",
    ],
  },
  {
    title: "5. Para qué usamos tus datos",
    body: [
      "Crear y proteger tu cuenta, y verificar tu identidad.",
      "Compartir tus viajes con tu círculo y enviar alertas de emergencia cuando lo pidas.",
      "Mostrar reseñas de conductores y la información de seguridad de la comunidad.",
      "Atender tus solicitudes, mejorar el servicio y cumplir obligaciones legales.",
      "No usamos tus datos para publicidad de terceros ni los vendemos.",
    ],
  },
  {
    title: "6. Con quién los compartimos",
    body: [
      "Con tu círculo de confianza, solo lo que tú decides compartir.",
      "Con proveedores que nos prestan servicios de infraestructura (por ejemplo, alojamiento de base de datos y envío de correos), que actúan como Encargados del Tratamiento bajo contrato y pueden estar fuera de Colombia, siempre con garantías de protección adecuadas.",
      "Para avisarte en tu celular usamos el servicio de notificaciones de Expo, que las entrega por Google (Android) o Apple (iPhone). Solo enviamos quién y qué pasó (por ejemplo, «Ana P. inició un viaje»); el destino, la placa y la ubicación solo se ven dentro de la app. Puedes apagar las notificaciones en los ajustes del teléfono.",
      "Con autoridades, cuando una ley o una orden judicial lo exija.",
    ],
  },
  {
    title: "7. Tus derechos",
    body: [
      "Según el artículo 8 de la Ley 1581 puedes: conocer, actualizar y rectificar tus datos; pedir prueba de la autorización que nos diste; saber cómo los usamos; presentar quejas ante la Superintendencia de Industria y Comercio (SIC); revocar la autorización o pedir que borremos tus datos cuando no exista un deber legal o contractual de conservarlos; y acceder a ellos gratis.",
      "Puedes eliminar tu cuenta cuando quieras desde la app, en Mi perfil → Eliminar mi cuenta. Si ya no tienes la app, pídelo escribiendo a nuestro correo desde el correo con el que te registraste.",
      `Para ejercerlos escribe a ${RESPONSIBLE.email}. Respondemos consultas en máximo 10 días hábiles y reclamos en máximo 15 días hábiles, como fija la ley.`,
    ],
  },
  {
    title: "8. Cuánto tiempo los guardamos",
    body: [
      "Guardamos tus datos mientras tengas tu cuenta y durante el tiempo que exijan las normas aplicables.",
      "Si eliminas tu cuenta borramos de inmediato tu perfil, tu foto, las fotos de tu documento y tu selfie, tus viajes, ubicaciones, alertas, tu círculo de confianza y tus notificaciones. Tus reseñas de conductores quedan anónimas, sin ningún dato que te identifique, para que sigan protegiendo a la comunidad. Solo guardamos la fecha de la eliminación, sin datos tuyos, como constancia de que atendimos tu solicitud.",
    ],
  },
  {
    title: "9. Seguridad",
    body: [
      "Protegemos tus datos con cifrado en tránsito, reglas de acceso por usuaria en la base de datos y almacenamiento privado para los documentos. Tu sesión en el teléfono se protege con tu rostro, huella o código del celular.",
    ],
  },
  {
    title: "10. Cambios a esta política",
    body: [
      "Si cambiamos esta política te avisaremos en la app antes de que el cambio aplique. Si cambia la finalidad del tratamiento, te pediremos una nueva autorización.",
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    title: "1. Qué es HERE",
    body: [
      "HERE es una app de acompañamiento para viajes en transporte por aplicación y taxi: te permite compartir tu recorrido con personas de confianza, enviar alertas y consultar reseñas de conductores hechas por otras usuarias.",
      "HERE no presta servicios de transporte ni es una línea de emergencias. En peligro inmediato llama al 123.",
    ],
  },
  {
    title: "2. Quién puede usarla",
    body: [
      "Debes ser mayor de edad, identificarte como mujer y completar la verificación de identidad. Una cuenta es personal e intransferible.",
    ],
  },
  {
    title: "3. Tu cuenta",
    body: [
      "Eres responsable de la información que registras y de mantener tu teléfono protegido. Avísanos si crees que alguien entró a tu cuenta.",
      "Podemos suspender cuentas que usen datos falsos, suplanten a otra persona o pongan en riesgo a la comunidad.",
    ],
  },
  {
    title: "4. Reseñas y contenido",
    body: [
      "Tus reseñas deben basarse en experiencias reales y ser respetuosas. No publiques datos personales de terceros (más allá de la placa), insultos ni acusaciones falsas.",
      "Podemos retirar contenido que incumpla estas reglas. Eres responsable de lo que publicas.",
    ],
  },
  {
    title: "5. Alertas y ubicación",
    body: [
      "Las alertas y el seguimiento en vivo dependen de tu conexión, tu batería, los permisos del teléfono y servicios de terceros (como WhatsApp). Hacemos todo lo posible para que funcionen, pero no podemos garantizar que siempre lleguen.",
      "Usamos tu ubicación solo durante viajes activos, como explica la Política de privacidad.",
    ],
  },
  {
    title: "6. Uso permitido",
    body: [
      "No uses HERE para acosar, vigilar a otras personas sin su consentimiento, enviar alertas falsas ni intentar acceder a datos ajenos.",
    ],
  },
  {
    title: "7. Responsabilidad",
    body: [
      "HERE es una herramienta de apoyo: no reemplaza tu criterio ni la acción de las autoridades. En la medida que lo permita la ley, no respondemos por los actos de conductores, plataformas de transporte u otras personas.",
    ],
  },
  {
    title: "8. Cambios y terminación",
    body: [
      "Podemos actualizar estos términos y te avisaremos en la app. Puedes dejar de usar HERE y pedir que eliminemos tu cuenta en cualquier momento.",
    ],
  },
  {
    title: "9. Ley aplicable",
    body: [
      "Estos términos se rigen por las leyes de Colombia. Como usuaria conservas los derechos que te da el Estatuto del Consumidor (Ley 1480 de 2011).",
    ],
  },
];
