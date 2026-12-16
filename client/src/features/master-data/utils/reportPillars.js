// The pillars of the philosophy of the school that a subject is placed under, for the Mid Semester report of a class.
export const REPORT_PILLARS = [
  { value: 'ARTISTIC_ABILITY', label: 'Artistic Ability' },
  { value: 'PRACTICAL_SKILLS', label: 'Practical Skills' },
  { value: 'PASSION', label: 'Passion' },
  { value: 'INTELLECT', label: 'Intellect' },
  { value: 'NATURALISTIC_ABILITY', label: 'Naturalistic Ability' },
  { value: 'EXCELLENCE', label: 'Excellence' },
  { value: 'SOCIAL_RESPONSIBILITY', label: 'Social Responsibility' },
  { value: 'SPIRITUAL_WELL_BEING', label: 'Spiritual Well-Being' },
]

export const pillarLabel = (value) => REPORT_PILLARS.find((pillar) => pillar.value === value)?.label ?? 'Not Placed'
