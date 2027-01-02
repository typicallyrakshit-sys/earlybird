# NYDC 2.0 — Final Combined Firestore Security Rules

Paste this entire ruleset into **Firebase Console → Firestore Database → Rules** for project `nydc-72b34` and click **Publish**.

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // ─── Helper Functions ───
    function isSignedIn() {
      return request.auth != null && request.auth.token.email != null;
    }

    function userEmail() {
      return request.auth.token.email.lower();
    }

    function isSiteAdmin() {
      return isSignedIn() && (
        userEmail() == 'dhamindhankher2010@gmail.com' ||
        userEmail() == 'typicallyrakshit@gmail.com' ||
        (
          exists(/databases/$(database)/documents/settings/admins) &&
          userEmail() in get(/databases/$(database)/documents/settings/admins).data.get('emails', [])
        )
      );
    }

    function isSocialFounder() {
      return isSignedIn() &&
        exists(/databases/$(database)/documents/settings/social_media) &&
        userEmail() in get(/databases/$(database)/documents/settings/social_media).data.get('founderEmails', []);
    }

    function isSocialEditor() {
      return isSiteAdmin() || isSocialFounder() || (
        isSignedIn() &&
        exists(/databases/$(database)/documents/settings/social_media) &&
        userEmail() in get(/databases/$(database)/documents/settings/social_media).data.get('headEmails', [])
      );
    }

    function isSocialMember() {
      return isSocialEditor() || (
        isSignedIn() &&
        exists(/databases/$(database)/documents/settings/social_media) &&
        (
          userEmail() in get(/databases/$(database)/documents/settings/social_media).data.get('memberEmails', []) ||
          userEmail() in get(/databases/$(database)/documents/settings/social_media).data.get('emails', [])
        )
      );
    }

    function isWorkspaceLeader() {
      return isSiteAdmin() || isSocialFounder() || (
        isSignedIn() &&
        exists(/databases/$(database)/documents/settings/workspace) && (
          userEmail() in get(/databases/$(database)/documents/settings/workspace).data.get('founderEmails', []) ||
          userEmail() in get(/databases/$(database)/documents/settings/workspace).data.get('coreEmails', [])
        )
      );
    }

    // ─── Edition 2 Collections ───
    match /registrations_edition2/{document=**} {
      allow read, write: if request.auth != null;
    }
    match /institutional_registrations_edition2/{document=**} {
      allow read, write: if request.auth != null;
    }

    // ─── Edition 1 Collections (Archived) ───
    match /registrations/{document=**} {
      allow read, write: if request.auth != null;
    }
    match /institutional_registrations/{document=**} {
      allow read, write: if request.auth != null;
    }

    // ─── Settings (replaces wildcard so rules aren't OR-ed open) ───
    match /settings/registration {
      allow read: if true;
      allow write: if isSiteAdmin();
    }
    match /settings/ipl_teams_edition2 {
      allow read, write: if isSignedIn();
    }
    match /settings/admins {
      // Kept readable because admin.js checks this before signInWithEmailAndPassword
      allow read: if true;
      allow write: if isSiteAdmin();
    }
    match /settings/hr {
      allow read: if isSignedIn();
      allow write: if isSiteAdmin();
    }
    match /settings/social_media {
      allow read: if isSignedIn();
      allow write: if isSocialEditor();
    }
    match /settings/workspace {
      allow read: if isSignedIn();
      allow write: if isWorkspaceLeader() || (
        !exists(/databases/$(database)/documents/settings/workspace) && (isSiteAdmin() || isSocialFounder())
      );
    }

    // ─── Social Media Content Calendar ───
    match /content_calendar_config/{docId} {
      // Milestone dates are shown on the shared Workspace calendar for signed-in team members.
      allow read: if isSignedIn();
      allow write: if isSocialEditor();
    }

    match /content_calendar_items/{itemId} {
      allow read: if isSocialMember() || isWorkspaceLeader();
      allow create, delete: if isSocialEditor();
      allow update: if isSocialEditor() || (
        isSocialMember() &&
        request.resource.data.diff(resource.data).affectedKeys()
          .hasOnly(['status', 'notes', 'updatedBy', 'updatedByRole', 'updatedAt'])
      );
    }

    // ─── PR Outreach CRM (inside Workspace tab) ───
    match /pr_outreach/{leadId} {
      allow read, create, update, delete: if isSignedIn();
    }

    // ─── Unified Workspace: Tasks (Phase 2) ───
    match /workspace_tasks/{taskId} {
      allow read, create, update, delete: if isSignedIn();
    }

    // ─── Unified Workspace: Scheduled Meetings (Phase 3) ───
    match /workspace_meetings/{meetingId} {
      allow read, create, update, delete: if isSignedIn();
    }

    // ─── Unified Workspace: On-Site WebRTC Meeting Rooms (Phase 4) ───
    match /meeting_rooms/{roomId} {
      allow read, write: if isSignedIn();

      match /peers/{peerId} {
        allow read, write: if isSignedIn();
      }
      match /signals/{signalId} {
        allow read, write: if isSignedIn();
      }
      match /chat/{msgId} {
        allow read, create: if isSignedIn();
        allow update, delete: if isWorkspaceLeader();
      }
      match /attendance/{emailKey} {
        allow read, write: if isSignedIn();
      }
    }
  }
}
```
