// Injected only by the ci-webview test build in the isolated hosted profile.
(async () => {
  const find = id => document.querySelector('[data-testid="' + id + '"]');
  async function until(predicate) {
    for (let i = 0; i < 600; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Project workflow did not reach expected state');
  }
  const sha = '018aa86ac184522052cbc9269bc8d781f845143e';
  const name = 'Project Fixture';
  const description = 'Review locally, keep settings';
  await until(() => Number(find('choose-folder')?.dataset.launchCount) > 0);
  const launchCount = Number(find('choose-folder').dataset.launchCount);
  if (launchCount === 1) {
    if (find('project-card')) throw new Error('Expected empty profile');
    if (navigator.userAgent.includes('Windows')) {
      find('choose-folder').click();
      await until(() => find('project-status')?.textContent === 'Selection cancelled.');
      if (find('project-card') || find('pending-sha')) throw new Error('Cancel retained a project');
    }
    find('choose-folder').click();
    await until(() => find('pending-sha')?.textContent.includes(sha) &&
      find('pending-name')?.textContent.includes(name));
    if (find('project-card')) throw new Error('Imported without confirmation');
    const field = find('project-description');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, description);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 100));
    find('confirm-import').click();
  } else if (launchCount !== 2) throw new Error('Unexpected launch count');
  await until(() => document.querySelectorAll('[data-testid="project-card"]').length === 1 &&
    find('project-card').dataset.projectId &&
    find('project-name')?.textContent.includes(name) &&
    find('project-sha')?.textContent.includes(sha) &&
    find('saved-description')?.textContent.includes(description));
  await window.__TAURI_INTERNALS__.invoke('project_verified', {launchCount});
})();
