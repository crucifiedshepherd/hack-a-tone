import { api } from 'sdk'

export default async function (message) {
  if (message.chat.type !== 'private' || !/^\/start(?:\s|$)/.test(message.text ?? '')) return
  await api.sendMessage({
    chat_id: message.chat.id,
    text: 'Добро пожаловать! Открой мини-приложение в профиле бота, выбери вуз и получи стартовую ферму.'
  })
}
