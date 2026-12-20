import { ApplicationLogosPanel } from '../../application-access/components/ApplicationLogosPanel.jsx'
import {
  BriefcaseBusiness,
  Building2,
  GraduationCap,
  Layers3,
  MapPinned,
  Puzzle,
  Shapes,
  Tags,
} from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '../../../components/layout/PageHeader.jsx'
import {
  applicationCategoriesApi,
  applicationScopesApi,
  buildingsApi,
  institutionsApi,
  jobLevelsApi,
  jobPositionsApi,
  majorsApi,
  pcActivitiesApi,
  religionsApi,
  subjectsApi,
  unitsApi,
} from '../api/masterDataApi.js'
import { SupportCaseloadCard } from '../components/SupportCaseloadCard.jsx'
import { ChildrenAllowanceCard } from '../components/ChildrenAllowanceCard.jsx'
import { GoogleAccountsCard } from '../components/GoogleAccountsCard.jsx'
import { GoogleReconciliationCard } from '../components/GoogleReconciliationCard.jsx'
import { MasterResourcePanel } from '../components/MasterResourcePanel.jsx'
import { Tabs } from '../../../components/ui/Tabs.jsx'

const resources = [
  {
    id: 'units',
    label: 'Units',
    singular: 'Unit',
    icon: Building2,
    api: unitsApi,
    itemLabel: 'units',
    unitHierarchy: true,
    description: 'Units form the organization structure used by connected applications. Child Units inherit their parent context.',
  },
  {
    id: 'job-positions',
    label: 'Job Positions',
    singular: 'Job Position',
    icon: BriefcaseBusiness,
    api: jobPositionsApi,
    itemLabel: 'positions',
    flags: [
      {
        field: 'is_teaching_position',
        checkboxLabel: 'Teaching position',
        checkboxDescription:
          'Use this for positions that are teaching roles (e.g. subject teachers).',
        badgeOn: 'Teaching',
        badgeOff: 'Non-teaching',
      },
    ],
    unitScope: true,
    positionCapacity: true,
    reassignmentPreview: {
      entityLabel: 'workforce member',
      columnLabel: 'Workforce Member',
      itemLabel: 'workforce members',
      idField: 'employee_id',
      nameField: 'full_name',
      secondaryField: 'employee_number',
      linkTo: (item) =>
        item.member_type === 'INTERN'
          ? `/interns/${item.employee_id}`
          : `/employees/${item.employee_id}`,
    },
  },
  {
    id: 'job-levels',
    label: 'Job Levels',
    singular: 'Job Level',
    icon: Layers3,
    api: jobLevelsApi,
    itemLabel: 'levels',
    flags: [
      {
        field: 'is_teaching_role',
        checkboxLabel: 'Teaching role',
        checkboxDescription:
          'Use this for job levels that should be treated as teaching staff.',
        badgeOn: 'Teaching',
        badgeOff: 'Non-teaching',
      },
    ],
    unitScope: true,
  },
  {
    id: 'buildings',
    label: 'Buildings',
    singular: 'Building',
    icon: MapPinned,
    api: buildingsApi,
    itemLabel: 'buildings',
  },
  {
    id: 'pc-activities',
    label: 'PC Activities',
    singular: 'PC Activity',
    icon: Puzzle,
    api: pcActivitiesApi,
    itemLabel: 'PC activities',
  },
]

const institutionResource = {
  id: 'institutions',
  label: 'Institutions',
  singular: 'Institution',
  icon: GraduationCap,
  api: institutionsApi,
  itemLabel: 'institutions',
}

const majorResource = {
  id: 'majors',
  label: 'Majors',
  singular: 'Major',
  icon: GraduationCap,
  api: majorsApi,
  itemLabel: 'majors',
}

const subjectResource = {
  id: 'subjects',
  label: 'Subjects',
  singular: 'Subject',
  icon: GraduationCap,
  api: subjectsApi,
  itemLabel: 'subjects',
  pillar: true,
  religionSubject: true,
  description: 'Subjects and activities taught in classes. A subject placed under a pillar of the philosophy of the school is in the Mid Semester report.',
}

const religionResource = {
  id: 'religions',
  label: 'Religions',
  singular: 'Religion',
  icon: GraduationCap,
  api: religionsApi,
  itemLabel: 'religions',
  religionMaster: true,
  description: 'Religion codes used by students and Religion Subjects. Codes remain stable for report history.',
}

const scopeResource = {
  id: 'application-scopes',
  label: 'Scopes',
  singular: 'Scope',
  icon: Shapes,
  api: applicationScopesApi,
  itemLabel: 'scopes',
}

const categoryResource = {
  id: 'application-categories',
  label: 'Categories',
  singular: 'Category',
  icon: Tags,
  api: applicationCategoriesApi,
  itemLabel: 'categories',
}

// Master data about the work people do lives in one tab with its own sub tabs, so a new list goes there and the
// sidebar stays short. The old links (?tab=job-positions and so on) open the right sub tab.
const EMPLOYMENT_SECTIONS = [
  { id: 'units', label: 'Units' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'job-positions', label: 'Job Positions' },
  { id: 'job-levels', label: 'Job Levels' },
  { id: 'education', label: 'Education' },
  { id: 'children-allowance', label: 'Children Allowance' },
  { id: 'google-accounts', label: 'Google Accounts' },
]

function EmploymentTab({ section, onSection }) {
  const active = EMPLOYMENT_SECTIONS.some((item) => item.id === section) ? section : 'units'
  return (
    <div className="space-y-6">
      <Tabs label="Employment master data" tabs={EMPLOYMENT_SECTIONS} active={active} onChange={onSection} />
      {active === 'education' ? (
        <div className="space-y-6">
          <MasterResourcePanel resource={institutionResource} />
          <MasterResourcePanel resource={majorResource} />
        </div>
      ) : active === 'children-allowance' ? (
        <ChildrenAllowanceCard />
      ) : active === 'google-accounts' ? (
        <>
          <GoogleAccountsCard />
          <GoogleReconciliationCard />
        </>
      ) : (
        <MasterResourcePanel resource={resources.find((resource) => resource.id === active)} />
      )}
    </div>
  )
}

// Master data about students and classes: the PC Activities list and the Special Ed caseload limit.
const ACADEMIC_SECTIONS = [
  { id: 'pc-activities', label: 'PC Activities' },
  { id: 'religions', label: 'Religions' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'special-ed-caseload', label: 'Special Ed Caseload' },
  { id: 'google-accounts', label: 'Google Accounts' },
]

function AcademicTab({ section, onSection }) {
  const active = ACADEMIC_SECTIONS.some((item) => item.id === section) ? section : 'pc-activities'
  return (
    <div className="space-y-6">
      <Tabs label="Academic master data" tabs={ACADEMIC_SECTIONS} active={active} onChange={onSection} />
      {active === 'special-ed-caseload' ? (
        <SupportCaseloadCard />
      ) : active === 'subjects' ? (
        <MasterResourcePanel resource={subjectResource} />
      ) : active === 'religions' ? (
        <MasterResourcePanel resource={religionResource} />
      ) : active === 'google-accounts' ? (
        <GoogleAccountsCard kind="students" />
      ) : (
        <MasterResourcePanel resource={resources.find((resource) => resource.id === 'pc-activities')} />
      )}
    </div>
  )
}

export default function MasterData() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const rawSection = searchParams.get('section')
  // Employment is the first tab, so a bare /master-data opens it, and the old links (?tab=units and so on) open
  // their sub tab. PC Activities and the Special Ed caseload moved to Academic; their old links still land there.
  const isAcademic =
    rawTab === 'academic' ||
    rawTab === 'pc-activities' ||
    (rawTab === 'employment' && rawSection === 'special-ed-caseload')
  const isScopesTab = rawTab === 'scopes'
  const academicSection = rawTab === 'pc-activities' ? 'pc-activities' : rawSection
  const employmentSection = rawTab === 'employment' ? rawSection : rawTab

  return (
    <div className="min-w-0">
      <PageHeader
        title="Master Data"
      />

      {isAcademic ? (
        <AcademicTab
          section={academicSection}
          onSection={(next) => setSearchParams({ tab: 'academic', section: next })}
        />
      ) : isScopesTab ? (
        <div className="space-y-6">
          <MasterResourcePanel resource={scopeResource} />
          <MasterResourcePanel resource={categoryResource} />
          <ApplicationLogosPanel />
        </div>
      ) : (
        <EmploymentTab
          section={employmentSection}
          onSection={(next) => setSearchParams({ tab: 'employment', section: next })}
        />
      )}
    </div>
  )
}
