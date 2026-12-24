// All text the user sees, in English. One line per text, grouped by page or component.
// Read it with useT() (./index.jsx): t('login.title') or t('review.showing', { shown: 3, total: 9 }).
// {name} is a placeholder: the component gives the value. Keep the same keys in mk.js.
// "npm run check:i18n" finds missing, unused and duplicate keys.
export default {
  // Brand
  'app.name': 'AI Hub',

  // Common: words used in more than one place
  'common.save': 'Save',
  'common.saving': 'Saving…',
  'common.cancel': 'Cancel',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.loading': 'Loading…',
  'common.loadingAreas': 'Loading areas…',
  'common.tryAgain': 'Try again',
  'common.logIn': 'Log in',
  'common.signUp': 'Sign up',
  'common.backToLogin': 'Back to log in',
  'common.email': 'Email',
  'common.password': 'Password',
  'common.title': 'Title',
  'common.status': 'Status',
  'common.department': 'Department',
  'common.area': 'Area',
  'common.aiTool': 'AI tool',
  'common.hoursPerWeek': 'Hours / week',
  'common.hours': '{value} h',
  'common.comments': 'Comments',
  'common.managerComment': 'Manager comment',
  'common.noUseCases': 'No use cases yet',

  // Status labels. The part after "status." is the value in the database and never changes.
  'status.Idea': 'Idea',
  'status.Manager approved': 'Manager approved',
  'status.Committee approved': 'Committee approved',
  'status.In development': 'In development',
  'status.Testing': 'Testing',
  'status.In use': 'In use',
  'status.Rejected': 'Rejected',

  // Role labels. The part after "role." is the value in the database and never changes.
  'role.employee': 'Employee',
  'role.manager': 'Manager',
  'role.reviewer': 'Reviewer',
  'role.admin': 'Admin',

  // AI tools: the product names (ChatGPT, Claude, ...) are not translated
  'tool.other': 'Other',
  'tool.otherNamed': 'Other: {name}',

  // Header menu; the first three are also the titles of the pages
  'nav.myUseCases': 'My use cases',
  'nav.review': 'Review',
  'nav.dashboard': 'Dashboard',
  'nav.label': 'Main',
  'nav.logOut': 'Log out',

  // Footer
  'footer.copyright': '© Würth Macedonia',

  // Password field
  'password.show': 'Show password',
  'password.hide': 'Hide password',

  // Problem preview
  'preview.showMore': 'Show more',
  'preview.showLess': 'Show less',

  // Confirmation dialog
  'confirm.deleting': 'Deleting…',

  // Access check
  'access.checking': 'Checking your access…',

  // Top of the log in and sign up card
  'auth.markAlt': 'Würth',
  'auth.company': 'Würth Macedonia',

  // Log in
  'login.title': 'Sign in to {app}',
  'login.busy': 'Logging in…',
  'login.wrongCredentials': 'Wrong email or password.',
  'login.noAccount': 'No account yet?',
  'login.forgot': 'Forgot password?',
  'login.passwordChanged': 'Your password was changed. You can log in with the new password.',

  // Forgot password
  'forgot.title': 'Forgot password',
  'forgot.hint': 'We will send you a link to set a new password.',
  'forgot.send': 'Send link',
  'forgot.busy': 'Sending…',
  'forgot.sent': 'If this email is registered, you will receive a link shortly.',
  'forgot.tooMany': 'Too many requests. Please wait a few minutes and try again.',

  // Reset password
  'reset.title': 'Reset password',
  'reset.continueHint': 'Click Continue to set a new password.',
  'reset.continue': 'Continue',
  'reset.newPassword': 'New password',
  'reset.repeatPassword': 'Repeat new password',
  'reset.save': 'Save new password',
  'reset.changed': 'Your password was changed.',
  'reset.mismatch': 'The two passwords are not the same.',
  'reset.samePassword': 'The new password must be different from the old one.',
  'reset.weakPassword': 'This password is too weak. Choose a longer or less common one.',
  'reset.failed': 'The password could not be changed. Please try again.',
  'reset.linkExpired': 'This link has expired or is not valid.',
  'reset.requestNew': 'Request a new link',

  // Sign up
  'signup.title': 'Create an account',
  'signup.fullName': 'Full name',
  'signup.passwordHint': 'At least 6 characters.',
  'signup.area': 'Area of work',
  'signup.chooseArea': 'Choose your area',
  'signup.areasFailed': 'Could not load areas',
  'signup.areasFailedHelp': 'Areas could not be loaded. Refresh the page.',
  'signup.busy': 'Creating account…',
  'signup.created': 'Account created. Check your email to confirm it, then log in.',
  'signup.haveAccount': 'Already have an account?',
  'signup.nameMissing': 'Please enter your full name.',
  'signup.areaMissing': 'Please choose your area.',
  'signup.passwordShort': 'The password must have at least 6 characters.',

  // My use cases
  'myUseCases.subtitle': 'How you use AI at work',
  'myUseCases.new': 'New use case',
  'myUseCases.loading': 'Loading your use cases…',
  'myUseCases.columnActions': 'Actions',
  'myUseCases.editLabel': 'Edit “{title}”',
  'myUseCases.deleteLabel': 'Delete “{title}”',
  'myUseCases.emptyHint': 'You have not logged any AI use cases. Press {button} at the top right to add the first one: what problem it solves, which AI tool you use and how many hours it saves you each week.',
  'myUseCases.lockedNote': 'Editing is closed because the status is “{status}”. Add new information as a comment. The use case can no longer be deleted.',
  'myUseCases.added': 'Use case added.',
  'myUseCases.saved': 'Changes saved.',
  'myUseCases.savedWithComment': 'Changes saved and comment added.',
  'myUseCases.deleted': 'Use case deleted.',
  'myUseCases.editLocked': 'This use case can no longer be edited, because its status has changed. Press Cancel and add the new information as a comment.',
  'myUseCases.notFound': 'This use case was not found or it is not yours. Reload the page and try again.',
  'myUseCases.commentNotSaved': 'Your changes to the use case were saved, but the comment was not. Your text is still here: press Save changes to try again. {error}',
  'myUseCases.deleteTitle': 'Delete this use case?',
  'myUseCases.deleteConfirm': 'Yes, delete',
  'myUseCases.deleteText': '“{title}” will be deleted permanently. This cannot be undone.',
  'myUseCases.deleteTextWithComments': '“{title}” will be deleted permanently, together with all its comments. This cannot be undone.',
  'myUseCases.deleteClosed': 'This use case can no longer be deleted: it is already past the {status} status.',

  // Use case form
  'form.editTitle': 'Edit use case',
  'form.intro': 'New use cases start with the status “{status}”. A manager reviews them later. After the status changes, you can no longer edit the use case, only add comments.',
  'form.titlePlaceholder': 'e.g. Drafting customer follow-up emails',
  'form.titleMissing': 'Enter a title.',
  'form.titleTooLong': 'The title can be at most {max} characters.',
  'form.problem': 'Problem it solves',
  'form.problemPlaceholder': 'What took time before, and how does AI help?',
  'form.problemMissing': 'Describe the problem this use case solves.',
  'form.selectTool': 'Select a tool',
  'form.toolMissing': 'Choose the AI tool.',
  'form.otherTool': 'Which tool?',
  'form.otherToolPlaceholder': 'e.g. Perplexity',
  'form.otherToolMissing': 'Write which AI tool you use.',
  'form.otherToolTooLong': 'The tool name can be at most {max} characters.',
  'form.selectArea': 'Select an area',
  'form.areaMissing': 'Choose an area.',
  'form.hours': 'Hours saved per week',
  'form.hoursInvalid': 'Enter a number, for example 2 or 1.5.',
  'form.hoursNegative': 'Hours cannot be negative. Enter 0 or more.',
  'form.hoursTooMany': 'A week has {max} hours. Enter a smaller number.',
  'form.optionalComment': 'Your comment (optional)',
  'form.saveChanges': 'Save changes',
  'form.add': 'Add use case',

  // Comments under a use case
  'comments.sectionLabel': 'Comments on “{title}”',
  'comments.add': 'Add comment',
  'comments.addLabel': 'Add comment to “{title}”',
  'comments.yourComment': 'Your comment',
  'comments.missing': 'Write a comment first.',
  'comments.missingForStatus': 'Write a comment to change the status.',
  'comments.showEarlier': '+ Show earlier comments ({count})',
  'comments.editManagerLabel': 'Edit manager comment on “{title}”',
  'comments.managerEmpty': 'The manager comment cannot be empty.',
  'comments.previousVersions': 'Previous versions ({count})',
  'comments.notAllowed': 'This use case was not found or you are not allowed to comment on it.',

  // Review
  'review.subtitle': "Every employee's AI use cases. Change the status where you are responsible, and leave a comment.",
  'review.filters': 'Filters',
  'review.all': 'All',
  'review.showing': 'Showing {shown} of {total}',
  'review.loading': 'Loading use cases…',
  'review.emptyText': 'No employee has logged an AI use case so far.',
  'review.noMatchTitle': 'Nothing matches these filters',
  'review.noMatchText': 'Try another status or department.',
  'review.clearFilters': 'Clear filters',
  'review.columnAuthor': 'Author',
  'review.columnUseCase': 'Use case',
  'review.columnReview': 'Review',
  'review.toolAndHours': '{tool} · {hours} / week',
  'review.unknownAuthor': 'Unknown author',
  'review.noteAuthorNotEmployee': 'A reviewer decides, because the author is not an employee.',
  'review.noteOtherDepartment': 'Not in your departments.',
  'review.noteReviewerNext': 'A reviewer decides the next step.',
  'review.changedMeanwhile': 'This use case has changed, was not found, or you are not allowed to change it. Reload the page.',
  'review.nothingSaved': 'Nothing was saved. {error}',
  'review.onlyStatusSaved': 'The status was changed to “{status}”, but the comment was not saved. Your text is still here: press Save to try again. {error}',
  'review.commentNotSaved': 'The comment was not saved. {error}',
  'review.changeCommentFirst': 'Change the comment to change the status.',
  'review.commentTooLong': 'The comment can be at most {max} characters.',
  'review.oldCommentNotKept': 'Nothing was saved: the old manager comment could not be kept in the previous versions. {error}',
  'review.commentNotChanged': 'The old text was added to the previous versions, but the manager comment was not changed. Your text is still here: press Save to try again. The old text will not be added twice. {error}',
  'review.commentAndStatusNotChanged': 'The old text was added to the previous versions, but the manager comment and the status were not changed. Your text is still here: press Save to try again. The old text will not be added twice. {error}',

  // Dashboard
  'dashboard.subtitle': 'How much time AI saves across the company.',
  'dashboard.totalHours': 'Total hours saved per week',
  'dashboard.totalHoursHint': 'Hours saved per week · status {status}',
  'dashboard.perStatus': 'Use cases per status',
  'dashboard.countHint': 'Number of use cases · all statuses',
  'dashboard.byDepartment': 'Hours per week by department',
  'dashboard.byDepartmentHint': 'Hours per week: {status} only, and all statuses.',
  'dashboard.allStatuses': 'All statuses',
  'dashboard.barColumn': 'Bar',
  'dashboard.total': 'Total',
  'dashboard.unknownDepartment': 'Unknown department',
  'dashboard.tools': 'Most used AI tools',

  // Errors from the server or the network. {action} is one of the "action." texts below.
  'error.offline': 'Could not reach the server. Check your internet connection and try again.',
  'error.sessionExpired': 'Your session has expired. Please log out and log in again.',
  'error.notAllowed': 'You are not allowed to {action}.',
  'error.invalidValues': 'Some of the values are not valid. Check the form and try again.',
  'error.areaGone': 'The selected area no longer exists. Pick another one.',
  'error.failed': 'Could not {action}. Please try again. ({message})',
  'error.unknown': 'unknown error',
  'action.loadMyUseCases': 'load your use cases',
  'action.loadUseCases': 'load the use cases',
  'action.loadDashboard': 'load the dashboard',
  'action.saveUseCase': 'save this use case',
  'action.changeUseCase': 'change this use case',
  'action.deleteUseCase': 'delete this use case',
  'action.saveComment': 'save this comment',
}
