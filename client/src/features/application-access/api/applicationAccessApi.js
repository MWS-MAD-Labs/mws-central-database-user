import { apiRequest } from '../../../lib/api.js'
import { compactSearchParams } from '../../../lib/url.js'

const ENTITLEMENTS = '/api/admin/application-entitlements'
const ROLES = '/api/admin/application-roles'
const PERMISSIONS = '/api/admin/application-permissions'
const RULES = '/api/admin/application-access-rules'
const ACCESS = '/api/admin/application-access'

export const applicationAccessApi = {
  async context() {
    const response = await apiRequest(`${ACCESS}/context`)
    return response.data
  },

  async listApplications(params = {}) {
    const query = compactSearchParams(params).toString()
    return apiRequest(`${ACCESS}/applications${query ? `?${query}` : ''}`)
  },

  async createApplication(payload) {
    const response = await apiRequest(`${ACCESS}/applications`, { method: 'POST', body: payload })
    return response.data
  },

  async getDetails(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/details`)
    return response.data
  },

  async updateDetails(applicationId, payload) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/details`, { method: 'PATCH', body: payload })
    return response.data
  },

  // What the Settings page adds to the setup: the token, who has access through which role, the latest changes.
  async getSettings(applicationId, { page = 1, size = 10, dateFrom, dateTo } = {}) {
    const range = `${dateFrom ? `&date_from=${encodeURIComponent(dateFrom)}` : ''}${dateTo ? `&date_to=${encodeURIComponent(dateTo)}` : ''}`
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/settings?page=${page}&size=${size}${range}`)
    return response.data
  },

  // What is done and what is still missing, worked out from the data.
  async getSetup(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/setup`)
    return response.data
  },

  // Makes the API client of the application. The token comes back once.
  async connect(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/connect`, { method: 'POST', body: {} })
    return response.data
  },

  // Changes what the connection of this application may read.
  async updateConnectionScopes(applicationId, scopeNames) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/connection-scopes`, {
      method: 'PATCH',
      body: { scope_names: scopeNames },
    })
    return response.data
  },

  // What stops this application from being removed, and what would go with it.
  async getRemoval(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/removal`)
    return response.data
  },

  // Asks the sign-in address of a saved application right now: 'ok', 'unreachable', 'wrong_path' or 'refused'.
  async checkApplicationNow(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/check`, { method: 'POST', body: {} })
    return response.data
  },

  // Stops the application and keeps its data. Restore turns it back on.
  async retireApplication(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/retire`, { method: 'POST', body: {} })
    return response.data
  },

  async restoreApplication(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/restore`, { method: 'POST', body: {} })
    return response.data
  },

  async removeApplication(applicationId, { forgetOrganizationId = false } = {}) {
    const query = forgetOrganizationId ? '?forget_organization_id=true' : ''
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}${query}`, { method: 'DELETE' })
    return response.data
  },

  // The Hub's sign-in settings, which go into its .env.
  async setHubAddress(applicationId, hubBaseUrl) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/hub-address`, { method: 'PATCH', body: { hub_base_url: hubBaseUrl } })
    return response.data
  },

  // No secret makes a new one, a secret given is kept as the one the Hub already runs with.
  async setHubSecret(applicationId, secret) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/hub-secret`, { method: 'POST', body: secret ? { secret } : {} })
    return response.data
  },

  // Gives an application a Hub secret of its own ('own') or replaces it ('rotate'). The secret comes back once.
  async setHubAppSecret(applicationId, action) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/hub-app-secret`, { method: 'POST', body: { action } })
    return response.data
  },

  // Whether a Hub answers at an address: 'ok', 'unreachable', 'not_hub', 'no_keys' or 'refused', and whether the key it
  // publishes is the one Central made: 'match', 'mismatch' or 'unknown'. cookieName is what the running Hub says its
  // shared session cookie is called, or null when it does not say.
  async checkHubAddress(url) {
    const response = await apiRequest(`${ACCESS}/hub-address-check?url=${encodeURIComponent(url)}`)
    return { verdict: response.data.verdict, key: response.data.key ?? 'unknown', cookieName: response.data.cookie_name ?? null }
  },

  // Makes the Hub's signing key. The private key is in this answer only. Replacing one that was kept needs the confirm.
  async makeHubSigningKey(confirmReplace = false) {
    const response = await apiRequest(`${ACCESS}/hub-signing-key`, { method: 'POST', body: confirmReplace ? { confirm_replace: true } : {} })
    return response.data
  },

  // Whether the sign-in address of an application answers: { verdict, suggestion }. The verdict is 'ok', 'unreachable',
  // 'wrong_path', 'unverifiable' or 'refused'. The suggestion is the address of a page that looks like its sign-in entry.
  async checkApplicationAddress(url) {
    const response = await apiRequest(`${ACCESS}/application-address-check?url=${encodeURIComponent(url)}`)
    return response.data
  },

  // Whether the Hub accepts this secret: 'ok', 'wrong', 'unreachable', 'no_check' or 'refused'.
  // Without an address the one kept for the Hub is asked.
  async checkHubSecret({ address, secret }) {
    const response = await apiRequest(`${ACCESS}/hub-secret-check`, {
      method: 'POST',
      body: { ...(address ? { address } : {}), secret },
    })
    return response.data.verdict
  },

  async secretsStatus() {
    const response = await apiRequest(`${ACCESS}/secrets-status`)
    return response.data
  },

  // Which applications take the Hub address and secret into their .env.
  async hubSecretImpact(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/hub-secret-impact`)
    return response.data.applications
  },

  async updateEnvSettings(applicationId, settings) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/env-settings`, { method: 'PATCH', body: settings })
    return response.data
  },

  // Replaces the token of the connection. The new token comes back once.
  async rotateConnection(applicationId, { mode = 'graceful', graceSeconds = 86400 } = {}) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/rotate`, {
      method: 'POST',
      body: { immediate: mode === 'emergency', grace_hours: mode === 'graceful' ? graceSeconds / 3600 : 0 },
    })
    return response.data
  },

  async publish(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/publish`, { method: 'POST', body: {} })
    return response.data
  },

  async unpublish(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/unpublish`, { method: 'POST', body: {} })
    return response.data
  },

  // Exceptions of one group, or of "other" (access no group covers), paged.
  async listExceptions(applicationId, params = {}) {
    const query = compactSearchParams(params).toString()
    return apiRequest(`${ACCESS}/apps/${applicationId}/exceptions${query ? `?${query}` : ''}`)
  },

  // Master data a scope picker needs: what exists where and which pairs match.
  async taxonomy() {
    const response = await apiRequest(`${ACCESS}/taxonomy`)
    return response.data
  },

  async scopeCatalog() {
    const response = await apiRequest(`${ACCESS}/scope-catalog`)
    return response.data
  },

  // Roles a group with this scope cannot take.
  async roleOptions(applicationId, params = {}) {
    const query = compactSearchParams(params).toString()
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/role-options?${query}`)
    return response.data
  },

  async reorderRoles(applicationId, roleIds) {
    const response = await apiRequest(`${ROLES}/order`, {
      method: 'PATCH',
      body: { application_id: applicationId, role_ids: roleIds },
    })
    return response.data
  },

  // Groups of one application with the exceptions under each.
  async getApplication(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}`)
    return response.data
  },

  async getUnitAssignments(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/unit-assignments`)
    return response.data
  },

  async getMentorAssignments(applicationId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/mentor-assignments`)
    return response.data
  },

  async getMentorAssignmentHistory(applicationId, menteePersonId) {
    const query = compactSearchParams({ mentee_person_id: menteePersonId }).toString()
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/mentor-assignments/history${query ? `?${query}` : ''}`)
    return response.data
  },

  async assignMentor(applicationId, payload) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/mentor-assignments`, {
      method: 'POST',
      body: payload,
    })
    return response.data
  },

  async setMentorMentees(applicationId, mentorPersonId, menteePersonIds) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/mentors/${mentorPersonId}/mentees`, {
      method: 'PUT',
      body: { mentee_person_ids: menteePersonIds },
    })
    return response.data
  },

  async endMentorAssignment(applicationId, assignmentId) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/mentor-assignments/${assignmentId}/end`, {
      method: 'POST',
      body: {},
    })
    return response.data
  },

  async replaceUnitAssignments(applicationId, payload) {
    const response = await apiRequest(`${ACCESS}/apps/${applicationId}/unit-assignments`, {
      method: 'PUT',
      body: payload,
    })
    return response.data
  },

  // Group rules and people in one paged list.
  async listAccess(params = {}) {
    const query = compactSearchParams(params).toString()
    return apiRequest(`${ACCESS}${query ? `?${query}` : ''}`)
  },

  // Active employees with what the application's groups already give them.
  async listCandidates(params = {}) {
    const query = compactSearchParams(params).toString()
    return apiRequest(`${ACCESS}/candidates${query ? `?${query}` : ''}`)
  },

  async grant(payload) {
    const response = await apiRequest(ENTITLEMENTS, { method: 'POST', body: payload })
    return response.data
  },

  async bulkGrant(payload) {
    const response = await apiRequest(`${ENTITLEMENTS}/bulk`, { method: 'POST', body: payload })
    return response.data
  },

  async updateEntitlement(id, payload) {
    const response = await apiRequest(`${ENTITLEMENTS}/${id}`, { method: 'PATCH', body: payload })
    return response.data
  },

  // Deletes the person's own access row. They fall back to group access.
  async removeEntitlement(id) {
    const response = await apiRequest(`${ENTITLEMENTS}/${id}`, { method: 'DELETE' })
    return response.data
  },

  async unblock(id) {
    const response = await apiRequest(`${ENTITLEMENTS}/unblock/${id}`, { method: 'PATCH' })
    return response.data
  },

  async revoke(id) {
    const response = await apiRequest(`${ENTITLEMENTS}/revoke/${id}`, { method: 'PATCH' })
    return response.data
  },

  async listRoles(params = {}) {
    const query = compactSearchParams(params).toString()
    const response = await apiRequest(`${ROLES}${query ? `?${query}` : ''}`)
    return response.data
  },

  async listPermissions(applicationId) {
    const response = await apiRequest(`${PERMISSIONS}?application_id=${encodeURIComponent(applicationId)}`)
    return response.data
  },

  async createPermission(payload) {
    const response = await apiRequest(PERMISSIONS, { method: 'POST', body: payload })
    return response.data
  },

  async createRole(payload) {
    const response = await apiRequest(ROLES, { method: 'POST', body: payload })
    return response.data
  },

  async updateRole(id, payload) {
    const response = await apiRequest(`${ROLES}/${id}`, { method: 'PATCH', body: payload })
    return response.data
  },

  async changeRoleKey(id, key) {
    const response = await apiRequest(`${ROLES}/${id}/key`, { method: 'PATCH', body: { key } })
    return response.data
  },

  async deleteRole(id) {
    const response = await apiRequest(`${ROLES}/${id}`, { method: 'DELETE' })
    return response.data
  },

  async getRule(id) {
    const response = await apiRequest(`${RULES}/${id}`)
    return response.data
  },

  async createRule(payload) {
    const response = await apiRequest(RULES, { method: 'POST', body: payload })
    return response.data
  },

  async updateRule(id, payload) {
    const response = await apiRequest(`${RULES}/${id}`, { method: 'PATCH', body: payload })
    return response.data
  },

  async deleteRule(id) {
    const response = await apiRequest(`${RULES}/${id}`, { method: 'DELETE' })
    return response.data
  },
}
