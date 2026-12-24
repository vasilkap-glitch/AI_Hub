// The Macedonian texts. All are empty for now: an empty text shows the English one from en.js.
// The keys must be exactly the same as in en.js, in the same order.
export default {
  // Brand
  'app.name': '',

  // Common: words used in more than one place
  'common.save': '',
  'common.saving': '',
  'common.cancel': '',
  'common.edit': '',
  'common.delete': '',
  'common.loading': '',
  'common.loadingAreas': '',
  'common.tryAgain': '',
  'common.logIn': '',
  'common.signUp': '',
  'common.email': '',
  'common.password': '',
  'common.title': '',
  'common.status': '',
  'common.department': '',
  'common.area': '',
  'common.aiTool': '',
  'common.hoursPerWeek': '',
  'common.hours': '',
  'common.comments': '',
  'common.managerComment': '',
  'common.noUseCases': '',

  // Status labels. The part after "status." is the value in the database and never changes.
  'status.Idea': '',
  'status.Manager approved': '',
  'status.Committee approved': '',
  'status.In development': '',
  'status.Testing': '',
  'status.In use': '',
  'status.Rejected': '',

  // Role labels. The part after "role." is the value in the database and never changes.
  'role.employee': '',
  'role.manager': '',
  'role.reviewer': '',
  'role.admin': '',

  // AI tools: the product names (ChatGPT, Claude, ...) are not translated
  'tool.other': '',
  'tool.otherNamed': '',

  // Header menu; the first three are also the titles of the pages
  'nav.myUseCases': '',
  'nav.review': '',
  'nav.dashboard': '',
  'nav.label': '',
  'nav.logOut': '',

  // Footer
  'footer.copyright': '',

  // Password field
  'password.show': '',
  'password.hide': '',

  // Problem preview
  'preview.showMore': '',
  'preview.showLess': '',

  // Confirmation dialog
  'confirm.deleting': '',

  // Access check
  'access.checking': '',

  // Top of the log in and sign up card
  'auth.markAlt': '',
  'auth.company': '',

  // Log in
  'login.title': '',
  'login.busy': '',
  'login.wrongCredentials': '',
  'login.noAccount': '',

  // Sign up
  'signup.title': '',
  'signup.fullName': '',
  'signup.passwordHint': '',
  'signup.area': '',
  'signup.chooseArea': '',
  'signup.areasFailed': '',
  'signup.areasFailedHelp': '',
  'signup.busy': '',
  'signup.created': '',
  'signup.haveAccount': '',
  'signup.nameMissing': '',
  'signup.areaMissing': '',
  'signup.passwordShort': '',

  // My use cases
  'myUseCases.subtitle': '',
  'myUseCases.new': '',
  'myUseCases.loading': '',
  'myUseCases.columnActions': '',
  'myUseCases.editLabel': '',
  'myUseCases.deleteLabel': '',
  'myUseCases.emptyHint': '',
  'myUseCases.lockedNote': '',
  'myUseCases.added': '',
  'myUseCases.saved': '',
  'myUseCases.savedWithComment': '',
  'myUseCases.deleted': '',
  'myUseCases.editLocked': '',
  'myUseCases.notFound': '',
  'myUseCases.commentNotSaved': '',
  'myUseCases.deleteTitle': '',
  'myUseCases.deleteConfirm': '',
  'myUseCases.deleteText': '',
  'myUseCases.deleteTextWithComments': '',
  'myUseCases.deleteClosed': '',

  // Use case form
  'form.editTitle': '',
  'form.intro': '',
  'form.titlePlaceholder': '',
  'form.titleMissing': '',
  'form.titleTooLong': '',
  'form.problem': '',
  'form.problemPlaceholder': '',
  'form.problemMissing': '',
  'form.selectTool': '',
  'form.toolMissing': '',
  'form.otherTool': '',
  'form.otherToolPlaceholder': '',
  'form.otherToolMissing': '',
  'form.otherToolTooLong': '',
  'form.selectArea': '',
  'form.areaMissing': '',
  'form.hours': '',
  'form.hoursInvalid': '',
  'form.hoursNegative': '',
  'form.hoursTooMany': '',
  'form.optionalComment': '',
  'form.saveChanges': '',
  'form.add': '',

  // Comments under a use case
  'comments.sectionLabel': '',
  'comments.add': '',
  'comments.addLabel': '',
  'comments.yourComment': '',
  'comments.missing': '',
  'comments.missingForStatus': '',
  'comments.showEarlier': '',
  'comments.editManagerLabel': '',
  'comments.managerEmpty': '',
  'comments.previousVersions': '',
  'comments.notAllowed': '',

  // Review
  'review.subtitle': '',
  'review.filters': '',
  'review.all': '',
  'review.showing': '',
  'review.loading': '',
  'review.emptyText': '',
  'review.noMatchTitle': '',
  'review.noMatchText': '',
  'review.clearFilters': '',
  'review.columnAuthor': '',
  'review.columnUseCase': '',
  'review.columnReview': '',
  'review.toolAndHours': '',
  'review.unknownAuthor': '',
  'review.noteAuthorNotEmployee': '',
  'review.noteOtherDepartment': '',
  'review.noteReviewerNext': '',
  'review.changedMeanwhile': '',
  'review.nothingSaved': '',
  'review.onlyStatusSaved': '',
  'review.commentNotSaved': '',
  'review.changeCommentFirst': '',
  'review.commentTooLong': '',
  'review.oldCommentNotKept': '',
  'review.commentNotChanged': '',
  'review.commentAndStatusNotChanged': '',

  // Dashboard
  'dashboard.subtitle': '',
  'dashboard.totalHours': '',
  'dashboard.totalHoursHint': '',
  'dashboard.perStatus': '',
  'dashboard.countHint': '',
  'dashboard.byDepartment': '',
  'dashboard.byDepartmentHint': '',
  'dashboard.allStatuses': '',
  'dashboard.barColumn': '',
  'dashboard.total': '',
  'dashboard.unknownDepartment': '',
  'dashboard.tools': '',

  // Errors from the server or the network. {action} is one of the "action." texts below.
  'error.offline': '',
  'error.sessionExpired': '',
  'error.notAllowed': '',
  'error.invalidValues': '',
  'error.areaGone': '',
  'error.failed': '',
  'error.unknown': '',
  'action.loadMyUseCases': '',
  'action.loadUseCases': '',
  'action.loadDashboard': '',
  'action.saveUseCase': '',
  'action.changeUseCase': '',
  'action.deleteUseCase': '',
  'action.saveComment': '',
}
