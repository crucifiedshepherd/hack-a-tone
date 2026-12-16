import { respond } from '../lib/respond.js'

export default async function (input, ctx) {
  return respond(ctx, input?.universityId ?? null)
}
