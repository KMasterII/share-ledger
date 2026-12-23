import { Boxes, Bot, Sparkles } from 'lucide-react'
import brand from '../art/brand.svg'
import { portrait } from './portraits'
import type { Person, Provider } from './model'

export function Logo() {
  return <img className="brand" alt="" draggable={false} src={brand} />
}
export function Avatar({ person, size = 32 }: { person: Pick<Person, 'avatar'>; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size }}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: portrait(person.avatar) }}
    />
  )
}
export function Service({ type, small = false }: { type: Provider; small?: boolean }) {
  const icon = type === 'ChatGPT' ? 'gpt' : type === 'Gemini' ? 'gem' : 'other'
  return (
    <span
      className={`service ${icon}${small ? ' small' : ''}`}
      aria-hidden
    >
      {icon === 'other' ? <Boxes /> : icon === 'gpt' ? <Bot className="service-art" /> : <Sparkles className="service-art" />}
    </span>
  )
}

export function Spot({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 144 100" aria-hidden className="spot">
      {index === 0 ? (
        <g>
          <path d="M27 32c20-31 56-28 81-12 20 13 23 44 2 60s-73 18-85-5c-5-10-6-30 2-43Z" fill="#d4e5ff" />
          <g transform="rotate(11 87 44)">
            <rect x="54" y="16" width="68" height="48" rx="9" fill="#8db8ff" />
            <path d="M54 26h68v9H54z" fill="#699dfb" />
          </g>
          <g transform="rotate(-10 66 58)">
            <rect x="26" y="31" width="79" height="53" rx="10" fill="#367af6" />
            <path d="M26 41q0-10 10-10h59q10 0 10 10v3H26" fill="#5590ff" />
            <circle cx="48" cy="55" r="7" fill="#fff" />
            <path d="M36 72q0-9 12-9t12 9Z" fill="white" />
            <path d="M70 55h23m-23 10h15" stroke="#d7e9ff" strokeWidth="4" strokeLinecap="round" />
          </g>
          <circle cx="105" cy="70" r="14" fill="white" />
          <path
            d="m99 70 4 4 8-9"
            fill="none"
            stroke="#2456d8"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M29 14q0 9 9 9-9 1-9 10-1-9-10-10 9 0 10-9" fill="#397bf4" />
          <circle cx="124" cy="51" r="3" fill="#639df6" />
        </g>
      ) : index === 1 ? (
        <g>
          <path d="M34 79C3 53 43 9 79 12s62 32 39 60C98 96 57 99 34 79" fill="#c4efde" />
          <circle cx="93" cy="38" r="15.5" fill="#56c7a1" />
          <path d="M65 72c0-13 12-21 28-21s28 8 28 21c0 3-2 5-5 5H70q-5 0-5-5" fill="#56c7a1" />
          <path d="M24 78c0-14 13-24 33-24s34 10 34 24q0 6-6 6H30q-6 0-6-6" fill="#149975" />
          <circle cx="57" cy="35" r="18.5" fill="#18ad83" />
          <path d="M57 70V55c11 0 18 3 24 7-4 6-10 12-24 8" fill="#0b8868" opacity=".3" />
          <path
            d="M26 40q0 8 8 8-8 1-8 9-1-8-9-9 8 0 9-8M116 11q0 10 10 10-10 1-10 11-1-10-11-11 10 0 11-10"
            fill="#15a77f"
          />
          <circle cx="113" cy="77" r="12" fill="#fff" />
          <path d="M108 77h10m-5-5v10" stroke="#168868" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d="M32 80C10 61 26 18 70 12c32-5 67 21 49 55-15 30-66 31-87 13" fill="#ffe3bc" />
          <g transform="rotate(-9 72 52)">
            <rect x="32" y="27" width="78" height="52" rx="11" fill="#d76e2c" />
            <g transform="rotate(-13 73 36)">
              <rect x="44" y="19" width="58" height="32" rx="4" fill="#ffb43c" />
              <rect x="49" y="24" width="48" height="22" rx="2" fill="#fff3c3" />
              <circle cx="73" cy="35" r="9" fill="#ffbe48" />
            </g>
            <rect x="32" y="35" width="82" height="48" rx="10" fill="#ff913e" />
            <path d="M32 45c0-5 4-10 10-10h62c5 0 10 4 10 10" fill="#ffa454" />
            <rect x="88" y="50" width="30" height="19" rx="7" fill="#fef2da" />
            <circle cx="98" cy="59.5" r="3.5" fill="#ed7b2b" />
          </g>
          <circle cx="40" cy="68" r="20" fill="#e78923" />
          <circle cx="38" cy="66" r="19" fill="#ffd254" />
          <circle cx="38" cy="66" r="15.5" fill="none" stroke="#fff0a9" strokeWidth="1.8" />
          <path
            d="m31.5 58 6.5 8.5 6.5-8.5M38 66v9m-6-8h12m-12 4h12"
            stroke="#bb6419"
            strokeWidth="2.6"
            fill="none"
            strokeLinecap="round"
          />
          <path d="M120 16q0 9 9 9-9 1-9 10-1-9-10-10 9 0 10-9" fill="#ff9b37" />
          <circle cx="29" cy="23" r="3" fill="#ffae38" />
        </g>
      )}
    </svg>
  )
}
