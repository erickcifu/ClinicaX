import { z } from "zod";


export const documentParamsSchema = z.object({
  id: z
    .string()
    .regex(
      /^\d+$/,
      "El ID del paciente debe ser numérico"
    )
    .transform((value) => BigInt(value)),

  documentId: z
    .string()
    .regex(
      /^\d+$/,
      "El ID del documento debe ser numérico"
    )
    .transform((value) => BigInt(value)),
});


const documentUrlSchema = z
  .string()
  .trim()
  .url("La URL del documento no es válida")
  .refine(
    (value) => {
      try {
        const protocol = new URL(value).protocol;
        return protocol === "http:" || protocol === "https:";
      } catch {
        return false;
      }
    },
    "La URL del documento debe utilizar HTTP o HTTPS"
  )
  .max(2000, "La URL del documento es demasiado larga");


export const createDocumentSchema = z.object({
  tipo: z
    .string()
    .trim()
    .min(2, "El tipo de documento es obligatorio")
    .max(50, "El tipo de documento es demasiado largo"),

  nombre_archivo: z
    .string()
    .trim()
    .min(1, "El nombre del archivo es obligatorio")
    .max(255, "El nombre del archivo es demasiado largo"),

  storage_url: documentUrlSchema,

  mime_type: z
    .string()
    .trim()
    .max(100, "El tipo MIME es demasiado largo")
    .optional()
    .nullable(),

  tamano_bytes: z
    .string()
    .regex(
      /^\d+$/,
      "El tamaño del archivo debe ser numérico"
    )
    .transform((value) => BigInt(value))
    .optional()
    .nullable(),

  hash_sha256: z
    .string()
    .trim()
    .regex(
      /^[a-fA-F0-9]{64}$/,
      "El hash SHA-256 no es válido"
    )
    .optional()
    .nullable(),

  observaciones: z
    .string()
    .trim()
    .max(2000, "Las observaciones son demasiado largas")
    .optional()
    .nullable(),

  id_consulta: z
    .string()
    .regex(
      /^\d+$/,
      "El ID de la consulta debe ser numérico"
    )
    .transform((value) => BigInt(value))
    .optional()
    .nullable(),
});


// La subida recibe solo campos clínicos. La ubicación y datos del archivo
// se obtienen del proveedor y del Buffer, nunca del formulario.
export const uploadDocumentSchema = createDocumentSchema
  .pick({
    tipo: true,
    id_consulta: true,
    observaciones: true,
  })
  .strict();


export const updateDocumentSchema = z
  .object({
    tipo: z
      .string()
      .trim()
      .min(2, "El tipo de documento es obligatorio")
      .max(50, "El tipo de documento es demasiado largo")
      .optional(),

    nombre_archivo: z
      .string()
      .trim()
      .min(1, "El nombre del archivo es obligatorio")
      .max(255, "El nombre del archivo es demasiado largo")
      .optional(),

    storage_url: documentUrlSchema.optional(),

    mime_type: z
      .string()
      .trim()
      .max(100, "El tipo MIME es demasiado largo")
      .optional()
      .nullable(),

    tamano_bytes: z
      .string()
      .regex(
        /^\d+$/,
        "El tamaño del archivo debe ser numérico"
      )
      .transform((value) => BigInt(value))
      .optional()
      .nullable(),

    hash_sha256: z
      .string()
      .trim()
      .regex(
        /^[a-fA-F0-9]{64}$/,
        "El hash SHA-256 no es válido"
      )
      .optional()
      .nullable(),

    observaciones: z
      .string()
      .trim()
      .max(2000, "Las observaciones son demasiado largas")
      .optional()
      .nullable(),

    id_consulta: z
      .string()
      .regex(
        /^\d+$/,
        "El ID de la consulta debe ser numérico"
      )
      .transform((value) => BigInt(value))
      .optional()
      .nullable(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message:
        "Debe enviar al menos un campo para actualizar",
    }
  );
