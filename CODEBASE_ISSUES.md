# Codebase Issue Findings

## Scope

This document records findings from the preceding codebase analysis and follow-up review. Creating this report did not involve another code review or test run.

- The follow-up review confirmed the onboarding deep-link issue.
- The other findings below came from the earlier source analysis and targeted helper checks.
- This is not an exhaustive repository audit or a confirmation of backend behavior.
- No application code was changed as part of this analysis.
- Line numbers refer to the source inspected during the analysis and may move as development continues.

## 1. Onboarding deep links silently lose the stage filter

**Priority:** P2 — medium

**Source:** [app/pages/customers/index.vue](app/pages/customers/index.vue), lines 91–99 and 124–137.

**Requirement:** [frontend-web-customer-onboarding-stage.md](frontend-web-customer-onboarding-stage.md), list filters and test checklist.

### Trigger and impact

Open `/customers?onboardingStage=ready_to_order&subscribed=false`.

The page reads `route.query.stage` rather than `route.query.onboardingStage`. The stage filter initializes to an empty string, so the outgoing API request filters only by subscription status. Customers from other onboarding stages appear in the intended upsell list.

### Evidence

The follow-up review reproduced the query-to-request logic using Vue Router's parser and the production stage-validation helper. Source inspection also confirmed the mismatch with the documented query parameter. This was not a browser/backend test.

### Recommended correction and regression check

Read the documented `onboardingStage` query parameter and keep filter state synchronized with the URL. Test that the example link generates a request containing both `onboardingStage=ready_to_order` and `subscribed=false`.

## 2. Failed pickup assignments still close the modal

**Priority:** P2 — medium

**Sources:**

- [app/pages/pickups/index.vue](app/pages/pickups/index.vue), lines 220–272.
- [app/composables/useApi.ts](app/composables/useApi.ts), lines 121–132.
- [app/composables/useErrorHandler.ts](app/composables/useErrorHandler.ts), lines 13–24.

### Trigger and impact

An assignment or reassignment request fails.

The API convenience methods catch the error, show an error toast, and return `null`. The assignment handler ignores that result, closes the modal, clears the selected request, and refreshes the list. Its surrounding `catch` does not receive the already-handled API error. The operator loses the current assignment context even though the operation failed.

### Evidence

A direct invocation of the production error-handling helper confirmed that a thrown error returns `null` and execution continues. The modal consequence follows from the assignment handler's code path; it was not browser-reproduced.

### Recommended correction and regression check

Check the API result before executing success-side effects, or use the throwing request helper with explicit error handling. Test that a rejected assignment leaves the modal open and preserves the selected request and entered values.

## 3. Bulk import treats malformed success responses as valid

**Priority:** P2 — medium

**Sources:**

- [app/utils/bulkImport.ts](app/utils/bulkImport.ts), lines 66–77.
- [app/components/BulkImportCustomersModal.vue](app/components/BulkImportCustomersModal.vue), lines 99–145.

### Trigger and impact

An import validation or commit endpoint returns HTTP 200 with an empty body or non-JSON content, such as an upstream HTML error page.

`parseImportResponse` converts a missing or unparseable body to `{}` and returns `{ ok: true, data: {} }`. The modal then advances to preview or results without the required response fields. TypeScript casts do not validate the server response at runtime.

### Evidence

Both empty-body and malformed-JSON HTTP 200 cases were directly reproduced using the production helper. Both returned success with an empty object.

### Recommended correction and regression check

Reject missing or malformed JSON and validate the required preview/commit response fields before changing the modal step. Add tests for empty bodies, HTML bodies, incorrect field types, and incomplete JSON objects; the modal must retain a recoverable error state.

## 4. Tracking can remain marked live after the stream ends

**Priority:** P2 — medium

**Source:** [app/pages/tracking/index.vue](app/pages/tracking/index.vue), lines 381–445 and 510–524.

### Trigger and impact

The tracking SSE response ends normally, causing `reader.read()` to return `done: true` without throwing.

The reader loop exits without clearing `connected`. The UI can continue displaying `Live`, and the reconnect button remains disabled because it depends on that flag. Driver positions stop updating while the connection indicator remains misleading.

### Evidence

Static control-flow inspection: connection state is cleared on errors or explicit disconnects, but not on normal stream completion. No live stream or browser test was performed.

### Recommended correction and regression check

Reset connection state when the active stream terminates, including clean EOF. Ensure cleanup from an older stream cannot reset a newer connection. Test normal completion, network failure, explicit cancellation, and reconnection; a terminated stream must not remain marked live.

## 5. SMS reports success without sending a message

**Priority:** High if exposed for operational use; otherwise explicitly mark it as demo functionality.

**Source:** [app/pages/comms/sms.vue](app/pages/comms/sms.vue), lines 25–38, 92–99, and 111–143.

### Trigger and impact

An operator composes an SMS and selects send.

`sendSms` waits on a timer, marks the operation successful, and adds an entry to local history. It does not call a messaging API. The recipient list and initial history also contain hard-coded sample data. An operator could believe customers were notified when no message was sent.

### Evidence

The production page's send handler was inspected. Its success path consists entirely of local state changes. Whether the page is intentionally available only as a prototype was not verified.

### Recommended correction and regression check

Integrate a real send endpoint and use its actual outcome, or disable sending and clearly label the page as a demo. Test that failed requests cannot create successful history entries and that reported delivery information comes from the backend rather than local recipient counts.

## Validation and coverage limitations

- The earlier `bun run test` execution passed **313 tests across 26 files**. Component tests emitted unresolved `UIcon` warnings.
- Several rate/subscription tests exercise test-local simulations rather than production workflows. For example, [rates-crud-success.test.ts](app/pages/management/__tests__/rates-crud-success.test.ts), lines 70–119, hard-codes successful outcomes in `simulateSuccessFlow`. Passing those tests does not establish that the corresponding UI behavior works.
- Production utility tests exist, but the discovered suite did not provide direct integration coverage for the authentication store, API wrapper, payment page, tracking page, or bulk-import modal.
- `bun run build` stopped with `EPERM` while clearing `node_modules/.cache/nuxt/.nuxt/dist/client/_nuxt`. Production build success remains unverified; this error does not establish an application compilation defect.
- Backend authorization, import atomicity, payment settlement, and external message delivery were not tested.

## Suggested order of work

1. Prevent operational users from receiving simulated SMS success feedback.
2. Correct pickup-assignment failure handling and import-response validation.
3. Correct tracking termination state and onboarding deep-link behavior.
4. Add regression tests against production handlers/components for each issue above.
