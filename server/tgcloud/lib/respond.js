import { db, EndpointError } from 'sdk'
import { loadState } from './profile.js'

export async function respond(ctx, selection) {
  const state = await loadState(db, ctx, Math.floor(Date.now() / 1000), selection)
  if (state.error) throw new EndpointError(state.error, { code: state.error })
  return state
}
