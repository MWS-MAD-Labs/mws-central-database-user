export const RELIGION_OPTIONS = [
  { value: 'ISLAM', label: 'Islam' },
  { value: 'PROTESTANTISM', label: 'Protestant' },
  { value: 'CATHOLICISM', label: 'Catholic' },
  { value: 'HINDUISM', label: 'Hindu' },
  { value: 'BUDDHISM', label: 'Buddhist' },
  { value: 'CONFUCIANISM', label: 'Confucian' },
  { value: 'OTHER', label: 'Other' },
]

export function religionLabel(code) {
  return RELIGION_OPTIONS.find((option) => option.value === code)?.label || code
}
