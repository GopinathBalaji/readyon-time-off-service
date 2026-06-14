export enum TimeOffStatus {
  // Local hold exists; no HCM debit has happened yet.
  PendingManagerApproval = 'PENDING_MANAGER_APPROVAL',
  // HCM accepted the debit.
  Approved = 'APPROVED',
  // Manager declined the request before HCM was debited.
  Rejected = 'REJECTED',
  // Employee/manager cancelled the request.
  Cancelled = 'CANCELLED',
  // HCM changed or rejected the request during final approval.
  Failed = 'FAILED',
}
