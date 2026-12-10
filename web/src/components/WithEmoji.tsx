const emoji = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/u

export function WithEmoji({ text, className = 'emoji' }: { text: string; className?: string }) {
  return text.split(emoji).map((part, index) => (
    emoji.test(part) ? <span className={className} key={index}>{part}</span> : part
  ))
}
