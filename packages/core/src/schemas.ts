import { z } from "zod";

const hostNamePattern = /^(?!\d+$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,13}[A-Za-z0-9])?$/;

const nonEmptyText = z.string().trim().min(1);

export const credentialSchema = z
  .object({
    password: z.string().min(1),
    username: nonEmptyText.max(256),
  })
  .strict();

export const hostnameOperationSchema = z
  .object({
    enabled: z.boolean().default(false),
    name: z.string().trim().regex(hostNamePattern).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.enabled && value.name === undefined) {
      context.addIssue({
        code: "custom",
        message: "Informe o novo nome do computador.",
        path: ["name"],
      });
    }
  });

export const membershipTargetSchema = z
  .object({
    kind: z.enum(["domain", "workgroup"]).default("domain"),
    name: nonEmptyText.max(255).default("itu.local"),
  })
  .strict();

export const membershipOperationSchema = z
  .object({
    currentDomainCredential: credentialSchema.optional(),
    destinationCredential: credentialSchema.optional(),
    enabled: z.boolean().default(false),
    target: membershipTargetSchema.default({ kind: "domain", name: "itu.local" }),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.enabled && value.destinationCredential === undefined) {
      context.addIssue({
        code: "custom",
        message: "Informe a credencial do destino.",
        path: ["destinationCredential"],
      });
    }
  });

const localAccountOperationShape = {
  enabled: z.boolean().default(false),
  password: z.string().min(1).optional(),
  username: nonEmptyText.max(256).optional(),
};

function requireLocalAccountFields(
  value: {
    readonly enabled: boolean;
    readonly password?: string | undefined;
    readonly username?: string | undefined;
  },
  context: z.RefinementCtx,
): void {
  if (!value.enabled) {
    return;
  }

  if (value.username === undefined) {
    context.addIssue({
      code: "custom",
      message: "Informe o nome de usuário local.",
      path: ["username"],
    });
  }

  if (value.password === undefined) {
    context.addIssue({
      code: "custom",
      message: "Informe a senha local.",
      path: ["password"],
    });
  }
}

const localAccountOperationSchema = z
  .object(localAccountOperationShape)
  .strict()
  .superRefine((value, context) => {
    requireLocalAccountFields(value, context);
  });

export const standardUserOperationSchema = z
  .object({
    ...localAccountOperationShape,
    fullName: z.string().trim().max(256).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    requireLocalAccountFields(value, context);
  });

export const configurationSchema = z
  .object({
    hostname: hostnameOperationSchema.default({ enabled: false }),
    localPassword: localAccountOperationSchema.default({ enabled: false }),
    membership: membershipOperationSchema.default({
      enabled: false,
      target: { kind: "domain", name: "itu.local" },
    }),
    standardUser: standardUserOperationSchema.default({ enabled: false }),
  })
  .strict();

export const systemInspectionSchema = z
  .object({
    elevated: z.boolean(),
    hostname: nonEmptyText.max(63),
    membership: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("domain"), name: nonEmptyText.max(255) }).strict(),
      z.object({ kind: z.literal("workgroup"), name: nonEmptyText.max(255) }).strict(),
    ]),
    nativePowerShell: z.boolean(),
    windowsEdition: nonEmptyText.max(255),
  })
  .strict();

export type Credential = z.infer<typeof credentialSchema>;
export type HostnameOperation = z.infer<typeof hostnameOperationSchema>;
export type MembershipOperation = z.infer<typeof membershipOperationSchema>;
export type ToolkitConfiguration = z.infer<typeof configurationSchema>;
export type SystemInspection = z.infer<typeof systemInspectionSchema>;

/** Configuração inicial com todas as operações desativadas. */
export const defaultConfiguration: ToolkitConfiguration = {
  hostname: { enabled: false },
  localPassword: { enabled: false },
  membership: {
    enabled: false,
    target: { kind: "domain", name: "itu.local" },
  },
  standardUser: { enabled: false },
};
