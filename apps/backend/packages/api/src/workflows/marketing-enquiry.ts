import { createHmac, randomUUID } from "node:crypto";
import { z } from "@medusajs/framework/zod";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { payloadHash } from "../lib/canonical-json";

export const enquirySchema = z
  .object({
    key: z.string().uuid(),
    name: z.string().trim().min(1).max(100),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((s) => s.toLowerCase()),
    restaurant: z.string().trim().min(1).max(160),
    phone: z.string().trim().max(40),
    locations: z.number().int().min(1).max(1000),
    plan: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
    billing: z.enum(["monthly", "annual"]),
    language: z.enum(["en", "ar"]),
    message: z.string().trim().max(2000),
    website: z.string().max(200),
    consent: z.literal(true),
  })
  .strict();
export type EnquiryInput = z.infer<typeof enquirySchema>;
const step = createStep(
  "hall-marketing-enquiry",
  async (input: EnquiryInput, { container }) => {
    const data = enquirySchema.parse(input);
    if (data.website)
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_ENQUIRY");
    const { key, website: _website, consent: _consent, ...fields } = data;
    const hash = payloadHash(fields);
    const result = await accessDb(container).transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `enquiry:${key}`,
      ]);
      const old = await trx("hall_marketing_enquiry")
        .where({ request_key: key })
        .first();
      if (old) {
        if (old.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return { accepted: true };
      }
      if (!(await trx("hall_billing_plan").where({code:data.plan,published:true}).first()))
        throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_PLAN");
      // Bound durable intake across replicas. Hash addresses rather than logging PII.
      const secret = String(
        container.resolve(ContainerRegistrationKeys.CONFIG_MODULE).projectConfig
          .http.jwtSecret,
      );
      const window = Math.floor(Date.now() / 900000);
      for (const [value, limit] of [
        ["marketing:global", 300],
        [`marketing:email:${fields.email}`, 5],
      ] as const) {
        const id = createHmac("sha256", secret)
          .update(`${window}:${value}`)
          .digest("hex");
        const limitResult = await trx.raw(
          "insert into hall_auth_limit(id,attempts,expires_at) values (?,1,?) on conflict(id) do update set attempts=hall_auth_limit.attempts+1 returning attempts",
          [id, new Date((window + 1) * 900000)],
        );
        if (limitResult.rows[0].attempts > limit) return { accepted: false };
      }
      await trx("hall_marketing_enquiry").insert({
        id: `hme_${randomUUID()}`,
        request_key: key,
        request_hash: hash,
        ...fields,
        consent_version: "2026-10-21",
      });
      return { accepted: true };
    });
    return new StepResponse(result);
  },
);
export const submitMarketingEnquiry = createWorkflow(
  { name: "hall-marketing-enquiry", store: false },
  function (input: EnquiryInput) {
    return new WorkflowResponse(step(input));
  },
);
