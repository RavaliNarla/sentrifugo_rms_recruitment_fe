import { recruiterApi, recruiterMultipartApi } from "./apiService";

const buildFilePath = (relativePath) => `/files/${relativePath}`;

const recruiterApiService = {
  // Requisitions
  createRequisition: (payload) => recruiterApi.post("/job-requisitions/create", payload),
  updateRequisition: (id, payload) => recruiterApi.put(`/job-requisitions/${id}`, payload),
  deleteRequisition: (id) => recruiterApi.delete(`/job-requisitions/${id}`),
  getRequisition: (id) => recruiterApi.get(`/job-requisitions/${id}`),
  getRequisitions: (page = 0, size = 20) => recruiterApi.get(`/job-requisitions?page=${page}&size=${size}`),
  searchRequisitions: (params) => recruiterApi.get("/job-requisitions/search", { params }),
  getRequisitionFilterOptions: () => recruiterApi.get("/job-requisitions/filter-options"),
  getApprovedRequisitions: () => recruiterApi.get("/job-requisitions/approved"),
  getL1Requisitions: (params) => recruiterApi.get("/job-requisitions/l1-requisitions", { params }),
  getL2Requisitions: (params) => recruiterApi.get("/job-requisitions/l2-requisitions", { params }),
  getL3Requisitions: (params) => recruiterApi.get("/job-requisitions/l3-requisitions", { params }),
  submitForApproval: (requisitionIds) => recruiterApi.post("/job-requisitions/submit-for-approval", requisitionIds),
  approveOrReject: (payload) => recruiterApi.post("/job-requisitions/approve-reject", payload),
  markFulfilled: (id) => recruiterApi.post(`/job-requisitions/${id}/fulfil`),
  unmarkFulfilled: (id) => recruiterApi.post(`/job-requisitions/${id}/unfulfil`),
  getRequisitionApprovalHistory: (id) => recruiterApi.get(`/job-requisitions/${id}/approval-history`),

  // Positions
  createPosition: (formData) => recruiterMultipartApi.post("/job-positions/create", formData),
  updatePosition: (id, formData) => recruiterMultipartApi.put(`/job-positions/${id}`, formData),
  deletePosition: (id) => recruiterApi.delete(`/job-positions/${id}`),
  getPositionsByRequisition: (requisitionId) => recruiterApi.get(`/job-positions/by-requisition/${requisitionId}`),
  getActivePositionsByRequisition: (requisitionId) => recruiterApi.get(`/job-positions/active-by-requisition/${requisitionId}`),
  getPosition: (id) => recruiterApi.get(`/job-positions/${id}`),

  // Candidates
  addCandidate: (formData) => recruiterMultipartApi.post("/candidates/add", formData),
  updateCandidate: (id, formData) => recruiterMultipartApi.put(`/candidates/${id}`, formData),
  deleteCandidate: (id) => recruiterApi.delete(`/candidates/${id}`),
  /** documentType: "photo" | "resume" | "id-proof" */
  deleteCandidateDocument: (id, documentType) =>
    recruiterApi.delete(`/candidates/${id}/documents/${documentType}`),
  searchCandidates: (params) => recruiterApi.get("/candidates/search", { params }),
  getCandidate: (id) => recruiterApi.get(`/candidates/${id}`),
  shortlistCandidate: (id) => recruiterApi.post(`/candidates/${id}/shortlist`),
  /** decision: "SHORTLIST" | "REJECT" | "HOLD" → SHORTLISTED / REJECTED / ON_HOLD. */
  decideCandidate: (id, decision) => recruiterApi.post(`/candidates/${id}/decision`, { decision }),
  /** HRMS GENDERS via recruiter B2B (forwards sessionStorage hrms_access_token). */
  getGenders: () => {
    const token = sessionStorage.getItem("hrms_access_token");
    const headers = token ? { "X-Hrms-Authorization": `Bearer ${token}` } : {};
    return recruiterApi.get("/candidates/genders", { headers });
  },
  downloadCandidateBulkTemplate: () =>
    recruiterApi.get("/candidates/bulk-template", { responseType: "blob" }),
  bulkImportCandidates: (positionId, file) => {
    const formData = new FormData();
    formData.append("file", file);
    return recruiterMultipartApi.post(`/candidates/bulk-import?positionId=${positionId}`, formData);
  },

  // Files - stored locally on disk; fetch with auth and return a blob URL for preview
  fetchFileBlobUrl: async (relativePath) => {
    if (!relativePath) throw new Error("No file path");
    const response = await recruiterApi.get(buildFilePath(relativePath), { responseType: "blob" });
    const ext = relativePath.split(".").pop()?.toLowerCase();
    const mimeByExt = {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const typedBlob = new Blob([response.data], {
      type: mimeByExt[ext] || response.data.type || "application/octet-stream",
    });
    return URL.createObjectURL(typedBlob);
  },

  // Committee management
  createPanel: (payload) => recruiterApi.post("/interview-panels/add", payload),
  updatePanel: (id, payload) => recruiterApi.put(`/interview-panels/update/${id}`, payload),
  deletePanel: (id) => recruiterApi.delete(`/interview-panels/delete/${id}`),
  getPanels: (params) => recruiterApi.get("/interview-panels/all", { params }),
  searchPanels: (params) => recruiterApi.get("/interview-panels/search", { params }),

  // Interview scheduling
  scheduleInterviews: (payload) => recruiterApi.post("/interview-scheduling/schedule", payload),
  scheduleInterviewsMultiDay: (payload) => recruiterApi.post("/interview-scheduling/schedule-multi-day", payload),
  rescheduleInterviews: (payload) => recruiterApi.post("/interview-scheduling/reschedule", payload),
  rescheduleInterviewsMultiDay: (payload) => recruiterApi.post("/interview-scheduling/reschedule-multi-day", payload),
  cancelInterviews: (candidateIds) => recruiterApi.post("/interview-scheduling/cancel", { candidateIds }),
  getInterviewSchedules: (params) => recruiterApi.get("/interview-scheduling/schedules", { params }),

  // Interview pool
  searchInterviewPool: (params) => recruiterApi.get("/interview-pool/search", { params }),
  getInterviewPoolRounds: (positionId) => recruiterApi.get("/interview-pool/rounds", { params: { positionId } }),
  getMyInterviewRequisitions: () => recruiterApi.get("/interview-pool/my-requisitions"),
  getMyInterviewPositionIds: (requisitionId) => recruiterApi.get("/interview-pool/my-position-ids", { params: { requisitionId } }),
  /** Interviewer Schedule position dropdown — panel interviews only (avoids empty ACTIVE∩plant filter). */
  getMyInterviewPositions: (requisitionId) => recruiterApi.get("/interview-pool/my-positions", { params: { requisitionId } }),
  getMyInterviews: (positionId, interviewDate) =>
    recruiterApi.get("/interview-pool/my-interviews", { params: { positionId, interviewDate: interviewDate || undefined } }),
  submitScore: (payload) => recruiterApi.post("/interview-pool/score", payload),
  submitScoreBatch: (payload) => recruiterApi.post("/interview-pool/score-batch", payload),

  // Screening Pool
  getScreeningDefaultRequirements: (positionId) =>
    recruiterApi.get("/screening-pool/default-requirements", { params: { positionId } }),
  inviteScreeningDocuments: (payload) => recruiterApi.post("/screening-pool/invite", payload),
  searchScreeningPool: (params) => recruiterApi.get("/screening-pool/search", { params }),
  updateScreeningRequirements: (candidateId, requirements) =>
    recruiterApi.put(`/screening-pool/${candidateId}/requirements`, requirements),
  getScreeningDocuments: (candidateId) => recruiterApi.get(`/screening-pool/${candidateId}/documents`),
  approveScreeningDocuments: (candidateId) => recruiterApi.post(`/screening-pool/${candidateId}/approve`),
  rejectScreeningDocuments: (candidateId) => recruiterApi.post(`/screening-pool/${candidateId}/reject`),
  reopenScreening: (candidateId) => recruiterApi.post(`/screening-pool/${candidateId}/reopen`),
  restartScreening: (candidateId, requirements) =>
    recruiterApi.post(`/screening-pool/${candidateId}/restart`, requirements || null),
  cancelScreening: (candidateId) => recruiterApi.post(`/screening-pool/${candidateId}/cancel`),

  // Compensation Management
  moveToCompensation: (candidateIds) => recruiterApi.post("/compensation-pool/move-in", candidateIds),
  updateCompensationDetails: (candidateId, details) => recruiterApi.put(`/compensation-pool/${candidateId}/details`, details),
  moveToOffer: (candidateIds) => recruiterApi.post("/compensation-pool/move-to-offer", candidateIds),
  searchCompensationPool: (params) => recruiterApi.get("/compensation-pool/search", { params }),

  // Offers (draft -> submit for L1/L2 approval -> auto-emailed on L2 approval)
  generateOffers: (payload) => recruiterApi.post("/offers/generate", payload),
  previewOffer: (payload) => recruiterApi.post("/offers/preview", payload),
  submitOffersForApproval: (candidateIds) => recruiterApi.post("/offers/submit-for-approval", candidateIds),
  approveOrRejectOffers: (payload) => recruiterApi.post("/offers/approve-reject", payload),
  getPendingOfferApprovals: (params) => recruiterApi.get("/offers/pending-approval", { params }),
  getOfferByCandidate: (candidateId) => recruiterApi.get(`/offers/by-candidate/${candidateId}`),
  getOfferApprovalHistory: (id) => recruiterApi.get(`/offers/${id}/approval-history`),
  /** ACCEPTED offers → HRMS onboarding; uses offer joining date; forwards sessionStorage hrms_access_token. */
  sendOffersToOnboarding: (candidateIds) => {
    const token = sessionStorage.getItem("hrms_access_token");
    const headers = token ? { "X-Hrms-Authorization": `Bearer ${token}` } : {};
    return recruiterApi.post("/offers/send-to-onboarding", candidateIds, { headers });
  },

  // Dashboard
  getDashboardSummary: () => recruiterApi.get("/dashboard/summary"),
  getDashboardDetails: (metric) => recruiterApi.get("/dashboard/details", { params: { metric } }),
};

export default recruiterApiService;
