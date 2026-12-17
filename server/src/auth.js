import {authMaxAge} from './config.js'
import {createPublicKey, verify} from 'node:crypto'

// Telegram production Ed25519 key, https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
const publicKey = createPublicKey({
  format:'der', type:'spki',
  key:Buffer.from('302a300506032b6570032100'+'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d','hex')
})

export function identity(raw, botId, now, key=publicKey) {
  try {
    const data = new URLSearchParams(raw)
    if (new Set(data.keys()).size !== data.size) return null
    const age = now - Number(data.get('auth_date'))
    if (!Number.isSafeInteger(age) || age < -30 || age > authMaxAge) return null
    const signature = Buffer.from(data.get('signature') || '', 'base64url')
    data.delete('signature')
    data.delete('hash')
    data.sort()
    const lines = [...data].map(([k,v])=>k+'='+v).join('\n')
    if (!verify(null,Buffer.from(botId+':WebAppData\n'+lines),key,signature)) return null
    const id = JSON.parse(data.get('user')).id
    return Number.isSafeInteger(id) && id>0 ? id : null
  } catch { return null }
}
