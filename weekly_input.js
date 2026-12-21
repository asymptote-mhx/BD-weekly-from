const DETAIL_STAGES = [
  "线索获取",
  "关键人接触",
  "需求确认",
  "资料收集",
  "初步方案",
  "标前准备",
  "投标中",
  "定标阶段",
  "合同签署",
  "建设期",
  "建成",
  "衔接下阶段招标",
];

const TECHNICAL_GROUP_OPTIONS = ["", "一组", "二组", "丁德强团队", "王启宇团队", "自行填写"];
const WEEKLY_PROGRESS_OPTIONS = ["项目接触", "前期方案", "招标流程", "维护服务"];
const UAD_VISIT_PARTICIPANTS = ["毛瀚轩", "杨鹏", "胡彦之", "楚冉"];
const CONTACT_METHOD_OPTIONS = ["线上交流", "当面拜访", "正式汇报", "商务接待", "陪同考察"];
const PLATFORM_SORT = window.MarketPlatformSort;
const LOCAL_WEEKLY_URL = "http://127.0.0.1:8798/weekly-input.html?v=20260704-plan-project";
const GITHUB_SETTINGS_KEY = "bd-weekly-github-settings";
const LEDGER_SNAPSHOT_PATH = "ledger/market_workbench_snapshot.json";
const state = {
  activeWeeklySection: "projects",
  ledgerProjects: [],
  ledgerSnapshot: null,
  ledgerSnapshotSha: "",
  platformResources: { platform_companies: [], platform_chain_people: [], project_platform_links: [] },
};

const elements = {
  weeklyInputPanel: document.getElementById("weeklyInputPanel"),
  weeklyTitleInput: document.getElementById("weeklyTitleInput"),
  weeklyVisitRows: document.getElementById("weeklyVisitRows"),
  weeklyVisitCount: document.getElementById("weeklyVisitCount"),
  weeklyProjectRows: document.getElementById("weeklyProjectRows"),
  weeklyPlanRows: document.getElementById("weeklyPlanRows"),
  addWeeklyVisitButton: document.getElementById("addWeeklyVisitButton"),
  refreshWeeklyResourcesButton: document.getElementById("refreshWeeklyResourcesButton"),
  addLedgerWeeklyProjectButton: document.getElementById("addLedgerWeeklyProjectButton"),
  addCustomWeeklyProjectButton: document.getElementById("addCustomWeeklyProjectButton"),
  addWeeklyPlanButton: document.getElementById("addWeeklyPlanButton"),
  saveWeeklyDraftButton: document.getElementById("saveWeeklyDraftButton"),
  completeWeeklyButton: document.getElementById("completeWeeklyButton"),
  weeklyFormResult: document.getElementById("weeklyFormResult"),
  githubOwnerInput: document.getElementById("githubOwnerInput"),
  githubRepoInput: document.getElementById("githubRepoInput"),
  githubBranchInput: document.getElementById("githubBranchInput"),
  githubTokenInput: document.getElementById("githubTokenInput"),
  saveGithubSettingsButton: document.getElementById("saveGithubSettingsButton"),
  weeklySectionTabs: document.querySelector(".weekly-section-tabs"),
  weeklyNavSummaryTitle: document.getElementById("weeklyNavSummaryTitle"),
  weeklyNavItems: document.getElementById("weeklyNavItems"),
};

function guardAgainstFileOpen() {
  if (location.protocol === "file:") {
    document.body.innerHTML = `
      <main class="file-open-warning">
        <h1>不能直接打开 HTML 文件</h1>
        <p>当前页面需要通过本地服务打开，才能保存周工作小结。</p>
        <p>请使用这个地址：</p>
        <a href="${LOCAL_WEEKLY_URL}">${LOCAL_WEEKLY_URL}</a>
      </main>
    `;
    return true;
  }
  return false;
}

if (guardAgainstFileOpen()) {
  throw new Error("Cannot run weekly input from file://");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mondayReportTitle(date = new Date()) {
  const monday = new Date(date);
  const day = monday.getDay() || 7;
  monday.setDate(monday.getDate() - day + 1);
  return `${String(monday.getFullYear()).slice(2)}${String(monday.getMonth() + 1).padStart(2, "0")}${String(monday.getDate()).padStart(2, "0")}_周工作小结`;
}

function optionHtml(options, selected = "") {
  return options.map((option) => `<option value="${escapeHtml(option)}"${option === selected ? " selected" : ""}>${escapeHtml(option || "暂未指定")}</option>`).join("");
}

function contactMethodOptions(selected = "") {
  const historical = selected && !CONTACT_METHOD_OPTIONS.includes(selected);
  const options = historical ? [...CONTACT_METHOD_OPTIONS, selected] : CONTACT_METHOD_OPTIONS;
  return `<option value="">请选择</option>${options.map((value) => `<option value="${escapeHtml(value)}"${selected === value ? " selected" : ""}>${escapeHtml(value)}${historical && selected === value ? "（历史选项）" : ""}</option>`).join("")}`;
}

function showWeeklyResult(message, type = "info") {
  elements.weeklyFormResult.textContent = message;
  elements.weeklyFormResult.className = `weekly-result ${type}`;
}

function isGitHubSaveMode() {
  return location.hostname.endsWith("github.io");
}

function todayText(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function weekMondayFromTitle(title) {
  const match = String(title || "").match(/^(\d{2})(\d{2})(\d{2})_/);
  if (!match) return todayText();
  return `20${match[1]}-${match[2]}-${match[3]}`;
}

function cleanWorkItem(value) {
  return String(value || "").trim().replace(/[。；; ]+$/g, "");
}

function weeklyMarkdownValue(value) {
  return String(value || "").replace(/\r\n?/g, "\n  ");
}

function weeklyFormPayloadToMarkdown(payload) {
  const title = payload.title || mondayReportTitle();
  const status = payload.status === "completed" ? "completed" : "draft";
  const lines = [
    "---",
    `status: ${status}`,
    `week_monday: ${weekMondayFromTitle(title)}`,
    `updated_at: ${todayText()}`,
    "---",
    "",
    `# ${title}`,
    "",
    "## 本周项目推进",
  ];
  const projects = Array.isArray(payload.projects) ? payload.projects : [];
  projects.forEach((project) => {
    if (!project.name) return;
    lines.push("", `### ${project.name}`);
    [
      ["项目ID", project.project_id],
      ["业主单位", project.owner_org],
      ["地区", project.region],
      ["技术配合组", project.technical_group],
      ["当前进度", project.progress],
      ["当前细分阶段", project.detail_stage],
      ["本周进展", project.current_update],
    ].forEach(([label, value]) => {
      lines.push(`- ${label}：${weeklyMarkdownValue(value)}`);
    });
    [
      ["下一节点时间", project.next_node_time],
      ["备注", project.note],
    ].forEach(([label, value]) => {
      lines.push(`- ${label}：${weeklyMarkdownValue(value)}`);
    });
  });
  lines.push("", "## 本周拜访与沟通");
  const visits = Array.isArray(payload.visits) ? payload.visits : [];
  const meaningfulVisits = visits.filter((visit) => Object.values(visit).some((value) => Array.isArray(value) ? value.length : Boolean(value)));
  if (meaningfulVisits.length) {
    meaningfulVisits.forEach((visit) => {
      lines.push(weeklyMarkdownValue(`- 接触日期：${visit.contact_date || ""}；平台公司ID：${visit.platform_company_id || ""}；平台公司：${visit.unit || ""}；接触对象：${visit.contact_people || visit.name || ""}；参与拜访人员：${visit.participants || ""}；接触方式：${visit.contact_method || ""}；对应项目：${visit.project || ""}；沟通内容：${visit.discussion || ""}；项目影响：${visit.project_impact || ""}；下一步行动：${visit.next_action || ""}；是否有效拜访：${visit.is_effective || ""}；`));
    });
  } else {
    lines.push("- 接触日期：；平台公司：；接触对象：；参与拜访人员：；接触方式：；对应项目：；沟通内容：；项目影响：；下一步行动：；");
  }
  lines.push("", "## 下周工作计划");
  const planItems = Array.isArray(payload.next_week_plan) ? payload.next_week_plan.map(formatWeeklyPlanItem).filter(Boolean) : [];
  if (planItems.length) {
    planItems.forEach((item, index) => lines.push(`${index + 1}. ${weeklyMarkdownValue(item)}`));
  } else {
    lines.push("1. ");
  }
  return `${lines.join("\n")}\n`;
}

function formatWeeklyPlanItem(item) {
  if (item && typeof item === "object") {
    const project = cleanWorkItem(item.project || "");
    const company = cleanWorkItem(item.platform_company || item.unit || "");
    const people = cleanWorkItem(item.contact_people || "");
    const work = cleanWorkItem(item.work || "");
    return [
      project ? `关联项目：${project}` : "",
      company ? `关联平台：${company}` : "",
      people ? `关联人员：${people}` : "",
      work ? `工作内容：${work}` : "",
    ].filter(Boolean).join("；");
  }
  return cleanWorkItem(item || "");
}

function loadGitHubSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(GITHUB_SETTINGS_KEY) || "{}");
    if (saved.owner) elements.githubOwnerInput.value = saved.owner;
    if (saved.repo) elements.githubRepoInput.value = saved.repo;
    if (saved.branch) elements.githubBranchInput.value = saved.branch;
    if (saved.token) elements.githubTokenInput.value = saved.token;
  } catch {
    localStorage.removeItem(GITHUB_SETTINGS_KEY);
  }
}

function collectGitHubSettings() {
  return {
    owner: elements.githubOwnerInput.value.trim() || "asymptote-mhx",
    repo: elements.githubRepoInput.value.trim() || "BD-weekly-data",
    branch: elements.githubBranchInput.value.trim() || "main",
    token: elements.githubTokenInput.value.trim(),
  };
}

async function saveGitHubSettings() {
  persistGitHubSettings();
  showWeeklyResult("GitHub 保存设置已保存在当前浏览器。", "success");
  if (isGitHubSaveMode() && collectGitHubSettings().token) {
    try {
      const count = await loadLedgerProjects();
      showWeeklyResult(`GitHub 设置已保存，已加载 ${count} 个台账项目。`, count ? "success" : "error");
      await loadWeeklyFromGitHub();
      if (!elements.weeklyVisitRows.children.length) addWeeklyVisitRow();
    } catch (error) {
      showWeeklyResult(`GitHub 设置已保存，但读取失败：${error.message || error}`, "error");
    }
  }
}

function persistGitHubSettings() {
  const settings = collectGitHubSettings();
  localStorage.setItem(GITHUB_SETTINGS_KEY, JSON.stringify(settings));
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToUtf8(value) {
  const binary = atob(String(value || "").replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function weeklyGitHubFilePath(title) {
  const fileName = `${title || mondayReportTitle()}.md`;
  return {
    fileName,
    path: `weekly/${encodeURIComponent(fileName).replace(/%2F/g, "-")}`,
  };
}

function githubContentUrl(settings, path) {
  return `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${path}?ref=${encodeURIComponent(settings.branch)}`;
}

function isActiveLedgerProject(project) {
  const status = String(project?.["记录状态"] || "").trim();
  return !status || status === "正常";
}

async function loadLedgerProjects() {
  if (!isGitHubSaveMode()) return state.ledgerProjects.length;
  const settings = collectGitHubSettings();
  if (!settings.token) throw new Error("请先填写 GitHub token，并点击“保存设置”。");
  const response = await fetch(githubContentUrl(settings, LEDGER_SNAPSHOT_PATH), { headers: githubHeaders(settings.token) });
  if (!response.ok) throw new Error(`台账快照读取失败：${await responseErrorMessage(response)}`);
  const file = await response.json();
  const snapshot = JSON.parse(base64ToUtf8(file.content || ""));
  state.ledgerSnapshot = snapshot;
  state.ledgerSnapshotSha = file.sha || "";
  state.ledgerProjects = Array.isArray(snapshot.projects) ? snapshot.projects.filter(isActiveLedgerProject) : [];
  state.platformResources = snapshot.platform_resources || state.platformResources;
  document.querySelectorAll("[data-ledger-project]").forEach((select) => {
    const selected = select.value;
    select.innerHTML = ledgerProjectOptions(selected);
  });
  refreshVisitResourceSelectors();
  refreshPlanResourceSelectors();
  return state.ledgerProjects.length;
}

let weeklyResourceRefreshInFlight = false;
async function refreshWeeklyResources(options = {}) {
  if (weeklyResourceRefreshInFlight) return;
  if (!collectGitHubSettings().token) {
    if (!options.silent) showWeeklyResult("请先填写 GitHub token 并保存设置，再刷新资源库。", "info");
    return;
  }
  weeklyResourceRefreshInFlight = true;
  const button = elements.refreshWeeklyResourcesButton;
  if (button) { button.disabled = true; button.textContent = "正在刷新..."; }
  try {
    await loadLedgerProjects();
    refreshVisitResourceSelectors();
    refreshPlanResourceSelectors();
    if (!options.silent) showWeeklyResult(`资源库已刷新：${platformCompanies().length} 家平台公司、${state.ledgerProjects.length} 个正常项目。`, "success");
  } catch (error) {
    if (!options.silent) showWeeklyResult(`资源库刷新失败：${error.message || error}`, "error");
  } finally {
    weeklyResourceRefreshInFlight = false;
    if (button) { button.disabled = false; button.textContent = "刷新资源库"; }
  }
}

async function existingGitHubFileSha(settings, path) {
  const cacheKey = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const url = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${path}?ref=${encodeURIComponent(settings.branch)}&_=${cacheKey}`;
  const response = await fetch(url, { headers: githubHeaders(settings.token), cache: "no-store" });
  if (response.status === 404) return "";
  if (!response.ok) {
    throw new Error(await responseErrorMessage(response));
  }
  const data = await response.json();
  return data.sha || "";
}

async function saveWeeklyToGitHub(payload) {
  const settings = collectGitHubSettings();
  if (!settings.token) {
    throw new Error("请先填写 GitHub token，并点击“保存设置”。");
  }
  persistGitHubSettings();
  return saveWeeklyToGitHubWithRetry(payload, settings);
}

async function saveWeeklyToGitHubWithRetry(payload, settings) {
  const maxAttempts = 3;
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await putWeeklyToGitHub(payload, settings);
    } catch (error) {
      if (!error.retryableConflict) throw error;
      lastError = error;
      if (attempt === maxAttempts) break;
      showWeeklyResult(`检测到周报已被更新，正在读取最新版本并自动重试（${attempt}/${maxAttempts - 1}）...`, "info");
      await new Promise((resolve) => setTimeout(resolve, attempt * 250));
    }
  }
  const conflict = new Error(`周报在保存期间被连续更新，自动重试仍未成功。请重新读取周报后再保存。${lastError?.message ? `（${lastError.message}）` : ""}`);
  conflict.retryableConflict = true;
  throw conflict;
}

async function putWeeklyToGitHub(payload, settings) {
  const { fileName, path } = weeklyGitHubFilePath(payload.title);
  const markdown = weeklyFormPayloadToMarkdown(payload);
  const sha = await existingGitHubFileSha(settings, path);
  const body = {
    message: `${payload.status === "completed" ? "Complete" : "Save draft"} ${fileName}`,
    content: utf8ToBase64(markdown),
    branch: settings.branch,
  };
  if (sha) body.sha = sha;
  const url = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${path}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: githubHeaders(settings.token),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const message = await responseErrorMessage(response);
    const error = new Error(message);
    error.retryableConflict = response.status === 409
      || (response.status === 422 && /sha|does not match/i.test(message))
      || /does not match/i.test(message);
    throw error;
  }
  return { file: fileName, path };
}

function weeklyLedgerProject(payloadProject, projects) {
  const projectId = String(payloadProject.project_id || "").trim();
  const idMatch = projectId ? projects.find((project) => String(project.project_id || "") === projectId) : null;
  if (idMatch) return idMatch;
  const name = String(payloadProject.name || "").trim();
  return projects.find((project) => String(project["项目名称"] || "").trim() === name);
}

function normalizePlatformName(value) {
  return String(value || "").replace(/[^0-9A-Za-z\u4e00-\u9fff]/g, "").toLowerCase();
}

function platformCompanyIndex(companies) {
  const byId = new Map();
  const names = [];
  (companies || []).forEach((company) => {
    const platformId = String(company.platform_company_id || "").trim();
    if (!platformId) return;
    byId.set(platformId, company);
    const aliases = [company["平台公司名称"], ...String(company["别名"] || "").split(/[、,，;；|]/)];
    aliases.forEach((alias) => {
      const normalized = normalizePlatformName(alias);
      if (!normalized) return;
      names.push({normalized, platformId});
      const shortened = normalized.replace(/(?:股份)?有限公司$|有限责任公司$/, "");
      if (shortened.length >= 4 && shortened !== normalized) names.push({normalized: shortened, platformId});
    });
  });
  names.sort((left, right) => right.normalized.length - left.normalized.length);
  return {byId, names};
}

function matchVisitPlatform(visit, index) {
  const requestedId = String(visit?.platform_company_id || "").trim();
  if (requestedId && index.byId.has(requestedId)) return requestedId;
  const normalized = normalizePlatformName(visit?.unit);
  if (!normalized || normalized === "/") return "";
  const match = index.names.find((candidate) => candidate.normalized.length >= 2 && (
    candidate.normalized === normalized
    || candidate.normalized.includes(normalized) && normalized.length >= 4
    || normalized.includes(candidate.normalized)
  ));
  return match?.platformId || "";
}

async function weeklyContactId(parts) {
  const bytes = new TextEncoder().encode(parts.join("|"));
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `weekly-${hex.slice(0, 16)}`;
}

function meaningfulWeeklyVisit(visit) {
  return [
    visit?.platform_company_id, visit?.unit, visit?.contact_people, visit?.name,
    visit?.participants, visit?.project, visit?.contact_method, visit?.discussion,
    visit?.project_impact, visit?.next_action,
  ].some((value) => String(value || "").trim());
}

async function buildWeeklyContactsFromPayload(payload, companies) {
  const companyIndex = platformCompanyIndex(companies);
  const sourceFile = `${payload.title || mondayReportTitle()}.md`;
  const rows = [];
  const unmatchedVisits = [];
  let matchedVisits = 0;
  for (const [visitIndex, visit] of (payload.visits || []).entries()) {
    if (!meaningfulWeeklyVisit(visit)) continue;
    const platformId = matchVisitPlatform(visit, companyIndex);
    if (!platformId) {
      unmatchedVisits.push({
        unmatched_id: `weekly-unmatched-${String(payload.title || "week").replace(/[^0-9A-Za-z_-]/g, "-")}-${visitIndex + 1}`,
        来源文件: sourceFile,
        周报标题: payload.title || "",
        原始序号: visitIndex + 1,
        ...structuredClone(visit),
      });
      continue;
    }
    matchedVisits += 1;
    const contactDate = String(visit.contact_date || weekMondayFromTitle(payload.title)).trim();
    const unit = String(visit.unit || "").trim();
    const project = String(visit.project || "").trim();
    const names = String(visit.contact_people || visit.name || "").split(/[、,，/|]/).map((name) => name.trim()).filter(Boolean);
    if (!names.length) names.push("");
    for (const name of names) {
      const detail = [visit.discussion, visit.project_impact].map((value) => String(value || "").trim()).filter(Boolean).join("；");
      rows.push({
        contact_id: await weeklyContactId([platformId, contactDate, unit, name, project, sourceFile]),
        platform_company_id: platformId,
        "接触日期": contactDate,
        "单位": unit,
        "接触对象": name,
        "姓名": name,
        "职务": String(visit.title || "").trim(),
        "参与拜访人员": String(visit.participants || "").trim(),
        "对应项目": project,
        "接触方式": String(visit.contact_method || "").trim(),
        "细节内容": detail,
        "下一步": String(visit.next_action || "").trim(),
        "来源文件": sourceFile,
        "来源类型": "周报",
      });
    }
  }
  return {rows, unmatchedVisits, matchedVisits};
}

function mergeWeeklyContactsForReport(platformResources, sourceFile, automaticRows, unmatchedVisits) {
  const resources = platformResources || {};
  const replaceableTypes = new Set(["周报", "周报（草稿）", "周报修订"]);
  const existing = (resources.contact_timeline || []).filter((row) => !(
    String(row["来源文件"] || "") === sourceFile
    && replaceableTypes.has(String(row["来源类型"] || "").trim())
  ));
  const merged = new Map([...existing, ...automaticRows].map((row) => [String(row.contact_id || ""), structuredClone(row)]));
  (resources.manual_contact_timeline || []).forEach((saved) => {
    const contactId = String(saved.contact_id || "");
    if (!contactId) return;
    if (String(saved["来源类型"] || "").trim() === "已删除") {
      merged.delete(contactId);
      return;
    }
    if (merged.has(contactId)) {
      const original = merged.get(contactId);
      merged.set(contactId, {...original, ...structuredClone(saved), "来源类型": "周报修订", "来源文件": saved["来源文件"] || original["来源文件"] || ""});
    } else {
      merged.set(contactId, structuredClone(saved));
    }
  });
  resources.contact_timeline = [...merged.values()].filter((row) => row.contact_id).sort((left, right) => String(right["接触日期"] || "").localeCompare(String(left["接触日期"] || "")));
  resources.unmatched_weekly_visits = [
    ...(resources.unmatched_weekly_visits || []).filter((row) => String(row["来源文件"] || "") !== sourceFile),
    ...unmatchedVisits,
  ];
  return resources;
}

async function updateLedgerFromWeeklyPayload(payload, settings) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      showWeeklyResult(`台账主档在同步期间发生更新，正在读取最新版并自动重试（${attempt - 1}/${maxAttempts - 1}）...`, "info");
      await new Promise((resolve) => setTimeout(resolve, (attempt - 1) * 250));
    }
    const response = await fetch(githubContentUrl(settings, LEDGER_SNAPSHOT_PATH), {headers: githubHeaders(settings.token), cache: "no-store"});
    if (!response.ok) throw new Error(`台账主档读取失败：${await responseErrorMessage(response)}`);
    const file = await response.json();
    const snapshot = JSON.parse(base64ToUtf8(file.content || ""));
    const projects = Array.isArray(snapshot.projects) ? snapshot.projects : [];
    const progressRecords = Array.isArray(snapshot.progress_records) ? snapshot.progress_records : [];
    let visitSync = {rows: [], unmatchedVisits: [], matchedVisits: 0};
    let updated = 0;
    const skipped = [];
    (payload.projects || []).forEach((weeklyProject, index) => {
      const project = weeklyLedgerProject(weeklyProject, projects);
      if (!project) {
        skipped.push(String(weeklyProject.name || weeklyProject.project_id || `第 ${index + 1} 个项目`));
        return;
      }
      const mappings = [
        ["业主单位", "owner_org"], ["当前进度", "progress"], ["当前细分阶段", "detail_stage"],
        ["下一节点时间", "next_node_time"], ["状态备注", "current_update"], ["下一步工作", "next_work"],
      ];
      mappings.forEach(([target, source]) => {
        const value = String(weeklyProject[source] || "").trim();
        if (value) project[target] = value;
      });
      project["最近更新时间"] = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
      const recordId = `weekly-${String(payload.title || "week").replace(/[^0-9A-Za-z_-]/g, "-")}-${project.project_id || index}`;
      const progress = {
        record_id: recordId,
        project_id: project.project_id,
        更新日期: weekMondayFromTitle(payload.title),
        来源文件: `${payload.title}.md`,
        当前阶段: weeklyProject.detail_stage || weeklyProject.progress || "",
        更新内容: weeklyProject.current_update || "",
        下一步工作: weeklyProject.next_work || "",
        下一节点时间: weeklyProject.next_node_time || "",
        是否已确认: "是",
      };
      const recordIndex = progressRecords.findIndex((row) => String(row.record_id || "") === recordId);
      if (progress["更新内容"] || progress["下一步工作"] || progress["下一节点时间"]) {
        if (recordIndex === -1) progressRecords.push(progress); else progressRecords[recordIndex] = {...progressRecords[recordIndex], ...progress};
      }
      updated += 1;
    });
    snapshot.projects = projects;
    snapshot.progress_records = progressRecords;
    snapshot.generated_at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    if (snapshot.platform_resources) {
      snapshot.platform_resources.projects = structuredClone(projects);
      const linkedIds = new Set((snapshot.platform_resources.project_platform_links || []).map((row) => String(row.project_id || "")));
      snapshot.platform_resources.unassigned_projects = projects.filter((project) => isActiveLedgerProject(project) && !linkedIds.has(String(project.project_id || "")));
      visitSync = await buildWeeklyContactsFromPayload(payload, snapshot.platform_resources.platform_companies || []);
      snapshot.platform_resources = mergeWeeklyContactsForReport(
        snapshot.platform_resources,
        `${payload.title || mondayReportTitle()}.md`,
        visitSync.rows,
        visitSync.unmatchedVisits,
      );
      snapshot.platform_resources.generated_at = snapshot.generated_at;
      snapshot.platform_resources.source = "GitHub 周报完成后自动同步";
    }
    const saveResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${LEDGER_SNAPSHOT_PATH}`, {
      method: "PUT",
      headers: githubHeaders(settings.token),
      body: JSON.stringify({message: `Update ledger from ${payload.title}`, content: utf8ToBase64(JSON.stringify(snapshot, null, 2)), branch: settings.branch, sha: file.sha}),
    });
    if (saveResponse.ok) {
      return {updated, skipped, syncedVisits: visitSync.matchedVisits, syncedContactRows: visitSync.rows.length, unmatchedVisits: visitSync.unmatchedVisits};
    }
    if ((saveResponse.status === 409 || saveResponse.status === 422) && attempt < maxAttempts) continue;
    throw new Error(`台账主档更新失败：${await responseErrorMessage(saveResponse)}`);
  }
  throw new Error("台账主档在同步期间被连续更新，自动重试仍未成功。");
}

async function loadWeeklyFromGitHub() {
  const settings = collectGitHubSettings();
  if (!settings.token) {
    showWeeklyResult("请先填写 GitHub token，并点击“保存设置”。", "info");
    return;
  }
  const title = elements.weeklyTitleInput.value.trim() || mondayReportTitle();
  const { fileName, path } = weeklyGitHubFilePath(title);
  showWeeklyResult(`正在读取本周小结：${fileName}...`, "info");
  try {
    const url = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${path}?ref=${encodeURIComponent(settings.branch)}`;
    const response = await fetch(url, { headers: githubHeaders(settings.token) });
    if (response.status === 404) {
      showWeeklyResult("本周还没有已保存的小结，可以直接开始填写。", "info");
      return;
    }
    if (!response.ok) {
      showWeeklyResult(`读取失败：${await responseErrorMessage(response)}`, "error");
      return;
    }
    const data = await response.json();
    const markdown = base64ToUtf8(data.content || "");
    renderWeeklyPayload(parseWeeklyMarkdownToPayload(markdown, title));
    showWeeklyResult(`已载入 GitHub 上的本周小结：${fileName}。`, "success");
  } catch (error) {
    showWeeklyResult(`读取失败：${error.message || error}`, "error");
  }
}

function parseKeyValueLine(line) {
  const cleaned = String(line || "").replace(/^-\s*/, "").trim();
  const index = cleaned.indexOf("：");
  if (index < 0) return ["", ""];
  return [cleaned.slice(0, index).trim(), cleaned.slice(index + 1).trim()];
}

function parseVisitLine(line) {
  const visit = {};
  const labels = ["单位", "平台公司", "平台公司ID", "姓名", "接触对象", "职务", "对应项目", "接触日期", "参与拜访人员", "接触方式", "沟通内容", "项目影响", "下一步行动", "下一步日期", "是否有效拜访"];
  const source = String(line || "").replace(/^-\s*/, "");
  const pattern = new RegExp(`(?:^|[；;])\\s*(${labels.sort((a, b) => b.length - a.length).join("|")})\\s*[：:]`, "g");
  const matches = [...source.matchAll(pattern)];
  matches.forEach((match, index) => {
      const end = index + 1 < matches.length ? matches[index + 1].index : source.length;
      const label = match[1];
      const value = source.slice(match.index + match[0].length, end).trim().replace(/[；;\s]+$/, "");
      if (label === "单位") visit.unit = value;
      if (label === "平台公司") visit.unit = value;
      if (label === "平台公司ID") visit.platform_company_id = value;
      if (label === "姓名") visit.name = value;
      if (label === "接触对象") visit.contact_people = value;
      if (label === "职务") visit.position = value;
      if (label === "对应项目") visit.project = value;
      if (label === "接触日期") visit.contact_date = value;
      if (label === "参与拜访人员") visit.participants = value;
      if (label === "接触方式") visit.contact_method = value;
      if (label === "沟通内容") visit.discussion = value;
      if (label === "项目影响") visit.project_impact = value;
      if (label === "下一步行动") visit.next_action = value;
      if (label === "下一步日期") visit.next_action_date = value;
      if (label === "是否有效拜访") visit.is_effective = value;
    });
  const discussions = parseProjectDiscussionText(visit.discussion);
  visit.project_discussions = discussions.filter((item) => item.name !== "其他");
  visit.general_discussion = discussions.find((item) => item.name === "其他")?.discussion || "";
  return visit;
}

function parseNextWeekWork(value) {
  return String(value || "")
    .split(/；\s*/)
    .map((item) => item.replace(/^\d+\.\s*/, "").trim())
    .filter(Boolean);
}

function parseWeeklyPlanLine(line) {
  const cleaned = String(line || "").replace(/^\d+\.\s*/, "").trim();
  const item = { project: "", platform_company: "", contact_people: "", work: "" };
  cleaned.split("；").forEach((part) => {
    const [label, value] = parseKeyValueLine(part);
    if (label === "关联项目") item.project = value;
    if (label === "关联平台" || label === "平台公司") item.platform_company = value;
    if (label === "关联人员" || label === "接触对象") item.contact_people = value;
    if (label === "工作内容") item.work = value;
  });
  if (!item.project && !item.platform_company && !item.contact_people && !item.work) item.work = cleaned;
  return item;
}

function structuredRecords(text, startPattern, markerPattern) {
  const records = [];
  let current = "";
  String(text || "").split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.replace(/\s+$/, "");
    if (startPattern.test(line)) {
      if (current.trim()) records.push(current.trim());
      current = line.replace(markerPattern, "").trim();
    } else if (line.trim() && current) {
      current += `\n${line.trim()}`;
    } else if (line.trim() && !current) {
      current = line.trim();
    }
  });
  if (current.trim()) records.push(current.trim());
  return records;
}

function markdownSection(text, heading) {
  const pattern = new RegExp(`(?:^|\\n)## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`);
  const match = String(text || "").match(pattern);
  return match ? match[1].trim() : "";
}

function parseWeeklyMarkdownToPayload(markdown, fallbackTitle = "") {
  const titleMatch = String(markdown || "").match(/^#\s+(.+)$/m);
  const payload = {
    title: titleMatch ? titleMatch[1].trim() : fallbackTitle || mondayReportTitle(),
    visits: [],
    projects: [],
    next_week_plan: [],
  };
  const visitsText = markdownSection(markdown, "本周拜访与沟通") || markdownSection(markdown, "主要拜访人员");
  payload.visits = structuredRecords(visitsText, /^\s*-\s+/, /^\s*-\s+/)
    .map(parseVisitLine)
    .filter((visit) => Object.values(visit).some(Boolean));

  const projectsText = markdownSection(markdown, "本周项目推进") || markdownSection(markdown, "项目跟进情况");
  payload.projects = projectsText
    .split(/\n###\s+/)
    .map((block) => block.replace(/^###\s+/, "").trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n");
      const project = { name: lines.shift().trim(), next_week_work: [] };
      let lastField = "";
      lines.forEach((line) => {
        const [label, value] = parseKeyValueLine(line);
        const fields = { 项目ID: "project_id", 业主单位: "owner_org", 地区: "region", 技术配合组: "technical_group", 当前进度: "progress", 当前细分阶段: "detail_stage", 本周进展: "current_update", 下一步工作: "next_work", 下一节点时间: "next_node_time", 关联项目: "related_project", 备注: "note" };
        const field = fields[label];
        if (field) { project[field] = value; lastField = field; return; }
        if (label === "下周工作") { project.next_week_work = parseNextWeekWork(value); lastField = ""; return; }
        if (line.trim() && lastField) project[lastField] = `${project[lastField] || ""}\n${line.trim()}`.trim();
      });
      return project;
    });
  payload.next_week_plan = structuredRecords(markdownSection(markdown, "下周工作计划"), /^\d+[.、]\s*/, /^\d+[.、]\s*/)
    .map(parseWeeklyPlanLine)
    .filter((item) => item.project || item.work);
  if (!payload.next_week_plan.length) {
    payload.next_week_plan = payload.projects.flatMap((project) => (project.next_week_work || []).map((work) => ({ project: project.name || "", work })));
  }
  return payload;
}

async function responseErrorMessage(response) {
  const text = await response.text();
  try {
    const data = JSON.parse(text);
    return data.error || data.message || text;
  } catch {
    return text;
  }
}

function platformCompanies() { return state.platformResources.platform_companies || []; }
function companyPeople(companyId) { return (state.platformResources.platform_chain_people || []).filter((row) => String(row.platform_company_id || "") === companyId); }
function companyProjects(companyId) {
  const ids = new Set((state.platformResources.project_platform_links || []).filter((row) => String(row.platform_company_id || "") === companyId).map((row) => String(row.project_id || "")));
  return state.ledgerProjects.filter((project) => ids.has(String(project.project_id || "")));
}
function projectCompanies(projectId) {
  const ids = new Set((state.platformResources.project_platform_links || []).filter((row) => String(row.project_id || "") === projectId).map((row) => String(row.platform_company_id || "")));
  return platformCompanies().filter((company) => ids.has(String(company.platform_company_id || "")));
}
function splitSelections(value) { return String(value || "").split(/[、,，|]/).map((item) => item.trim()).filter(Boolean); }
function combineSelections(...values) {
  return [...new Set(values.flatMap(splitSelections))].join("、");
}
function unmatchedSelections(value, availableLabels) {
  const available = new Set(availableLabels.map((item) => String(item || "").trim()).filter(Boolean));
  return splitSelections(value).filter((item) => !available.has(item)).join("、");
}
function normalizedProjectSearch(value) { return String(value || "").trim().toLocaleLowerCase("zh-CN"); }
function parseProjectDiscussionText(value) {
  const items = [];
  let current = null;
  String(value || "").split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const match = line.match(/^【(.+?)】\s*(.*)$/);
    if (match) {
      current = {name: match[1].trim(), discussion: match[2].trim()};
      items.push(current);
    } else if (current) {
      current.discussion = `${current.discussion}\n${line}`.trim();
    }
  });
  return items;
}
function selectedVisitProjectEntries(wrapper) {
  return [...wrapper.querySelectorAll("[data-selected-visit-project]")].map((input) => ({
    id: input.value,
    name: input.dataset.choiceLabel || "未命名项目",
  }));
}
function setVisitProjectSelection(wrapper, id, name, checked) {
  const store = wrapper.querySelector("[data-visit-selected-projects]");
  const existing = [...store.querySelectorAll("[data-selected-visit-project]")].find((input) => input.value === id);
  if (!checked) { existing?.remove(); return; }
  if (existing) return;
  const input = document.createElement("input");
  input.type = "hidden";
  input.value = id;
  input.dataset.choiceLabel = name;
  input.dataset.selectedVisitProject = "";
  store.appendChild(input);
}
function initializeVisitProjectSelection(wrapper, row = {}) {
  const ids = new Set(splitSelections(row.project_ids));
  const names = new Set(splitSelections(row.project));
  state.ledgerProjects.forEach((project) => {
    const id = String(project.project_id || "");
    const name = String(project["项目名称"] || "未命名项目");
    if (ids.has(id) || names.has(name)) setVisitProjectSelection(wrapper, id, name, true);
  });
}
function initializeProjectDiscussionDrafts(wrapper, row = {}) {
  const marked = parseProjectDiscussionText(row.discussion);
  const explicit = Array.isArray(row.project_discussions) ? row.project_discussions : [];
  const source = explicit.length ? explicit : marked;
  wrapper._projectDiscussionDrafts = new Map(source.filter((item) => item?.name && item.name !== "其他").map((item) => [String(item.project_id || item.name), String(item.discussion || "")]));
  const selected = selectedVisitProjectEntries(wrapper);
  if (!source.length && selected.length === 1 && row.discussion) wrapper._projectDiscussionDrafts.set(selected[0].id || selected[0].name, String(row.discussion));
  wrapper._generalDiscussion = String(row.general_discussion || source.find((item) => item?.name === "其他")?.discussion || (!source.length && selected.length !== 1 ? row.discussion || "" : ""));
}
function renderProjectDiscussionInputs(wrapper) {
  wrapper.querySelectorAll("[data-project-discussion-key]").forEach((input) => wrapper._projectDiscussionDrafts.set(input.dataset.projectDiscussionKey, input.value));
  const general = wrapper.querySelector("[data-visit-general-discussion]");
  if (general && wrapper.dataset.projectDiscussionsRendered === "true") wrapper._generalDiscussion = general.value;
  const selected = selectedVisitProjectEntries(wrapper);
  const custom = splitSelections(wrapper.querySelector("[data-visit-custom-projects]")?.value).map((name) => ({id: `custom:${name}`, name}));
  const entries = [...selected, ...custom].filter((item, index, rows) => rows.findIndex((row) => row.name === item.name) === index);
  const container = wrapper.querySelector("[data-project-discussions]");
  container.innerHTML = entries.length ? entries.map((item) => {
    const key = item.id || item.name;
    const value = wrapper._projectDiscussionDrafts.get(key) || wrapper._projectDiscussionDrafts.get(item.name) || "";
    return `<label class="project-discussion-item"><span>${escapeHtml(item.name)}</span><textarea rows="3" data-project-discussion-key="${escapeHtml(key)}" data-project-discussion-id="${escapeHtml(item.id)}" data-project-discussion-name="${escapeHtml(item.name)}" placeholder="填写本次围绕该项目讨论的内容和关键信息">${escapeHtml(value)}</textarea></label>`;
  }).join("") : '<p class="project-discussion-empty">选择讨论项目后，将在这里分别填写每个项目的讨论内容。</p>';
  const generalInput = wrapper.querySelector("[data-visit-general-discussion]");
  if (generalInput) generalInput.value = wrapper._generalDiscussion || "";
  wrapper.dataset.projectDiscussionsRendered = "true";
}
function platformCompanyOptionGroups(selectedId = "", linkedIds = new Set()) {
  return PLATFORM_SORT.groupCompanies(platformCompanies()).map((province) => province.categories.map(({category, rows}) => {
    const sortedRows = [...rows].sort((left, right) => Number(linkedIds.has(String(right.company.platform_company_id || ""))) - Number(linkedIds.has(String(left.company.platform_company_id || ""))));
    const options = sortedRows.map(({company, selectionCode}) => {
      const id = String(company.platform_company_id || "");
      const relation = linkedIds.has(id) ? "（项目关联）" : "";
      return `<option value="${escapeHtml(id)}"${id === String(selectedId || "") ? " selected" : ""}>${escapeHtml(selectionCode)}｜${escapeHtml(company["平台公司名称"] || "未命名平台")}${relation}</option>`;
    }).join("");
    return `<optgroup label="${escapeHtml(`${province.name} ${province.code}｜${category}`)}">${options}</optgroup>`;
  }).join("")).join("");
}
function companyOptions(selectedId = "", fallbackName = "") {
  const fallback = fallbackName && !selectedId ? `<option value="" selected>${escapeHtml(fallbackName)}（旧记录，待关联资源库）</option>` : "";
  return `<option value="">选择平台公司</option>${fallback}${platformCompanyOptionGroups(selectedId)}`;
}
function dependentVisitOptions(row, companyId, query = "", showAll = false) {
  const selectedPeople = new Set(splitSelections(row.contact_people || row.name));
  const selectedPersonIds = new Set(splitSelections(row.contact_person_ids));
  const people = companyPeople(companyId).map((person) => {
    const value = person.item_id || person["姓名"] || "";
    const label = person["姓名"] || "姓名待补充";
    const checked = selectedPersonIds.has(person.item_id) || selectedPeople.has(person["姓名"]);
    return `<label class="visit-choice"><input type="checkbox" value="${escapeHtml(value)}" data-choice-label="${escapeHtml(label)}"${checked ? " checked" : ""}><span><strong>${escapeHtml(label)}</strong>${person["决策角色"] ? `<small>${escapeHtml(person["决策角色"])}</small>` : ""}</span></label>`;
  }).join("");
  const selectedProjects = new Set(splitSelections(row.project));
  const selectedProjectIds = new Set(splitSelections(row.project_ids));
  const linkedProjectIds = new Set(companyProjects(companyId).map((project) => String(project.project_id || "")));
  const sortedProjects = [...state.ledgerProjects].sort((left, right) => {
    const linkedDelta = Number(linkedProjectIds.has(String(right.project_id || ""))) - Number(linkedProjectIds.has(String(left.project_id || "")));
    return linkedDelta || String(left["项目名称"] || "").localeCompare(String(right["项目名称"] || ""), "zh-CN");
  });
  const normalizedQuery = normalizedProjectSearch(query);
  let matchingProjects = normalizedQuery
    ? sortedProjects.filter((project) => normalizedProjectSearch(project["项目名称"]).includes(normalizedQuery))
    : sortedProjects.filter((project) => linkedProjectIds.has(String(project.project_id || "")) || selectedProjectIds.has(project.project_id) || selectedProjects.has(project["项目名称"]));
  if (!normalizedQuery && showAll) matchingProjects = sortedProjects;
  if (!normalizedQuery && !matchingProjects.length) matchingProjects = sortedProjects.slice(0, 12);
  const visibleProjects = matchingProjects.slice(0, 40);
  const projects = visibleProjects.map((project) => {
    const value = project.project_id || "";
    const label = project["项目名称"] || "未命名项目";
    const checked = selectedProjectIds.has(project.project_id) || selectedProjects.has(project["项目名称"]);
    const relation = companyId && linkedProjectIds.has(String(project.project_id || "")) ? "<small>平台关联</small>" : "";
    return `<label class="visit-choice"><input type="checkbox" value="${escapeHtml(value)}" data-choice-label="${escapeHtml(label)}"${checked ? " checked" : ""}><span><strong>${escapeHtml(label)}</strong>${relation}</span></label>`;
  }).join("");
  return { people, projects, projectCount: matchingProjects.length, projectTruncated: matchingProjects.length > visibleProjects.length };
}
function refreshVisitDependencies(wrapper, row = {}) {
  const companyId = wrapper.querySelector('[data-weekly-field="platform_company_id"]').value;
  const query = wrapper.querySelector("[data-visit-project-search]")?.value || "";
  const options = dependentVisitOptions(row, companyId, query, wrapper.dataset.showAllProjects === "true");
  wrapper.querySelector("[data-visit-people]").innerHTML = options.people || `<span class="visit-choice-empty">${companyId ? "该公司尚未录入决策链人员" : "请先选择平台公司"}</span>`;
  wrapper.querySelector("[data-visit-projects]").innerHTML = options.projects || '<span class="visit-choice-empty">没有找到项目，可更换关键词或在下方手填</span>';
  const summary = wrapper.querySelector("[data-visit-project-summary]");
  if (summary) summary.textContent = `已选 ${selectedVisitProjectEntries(wrapper).length} 个；当前显示 ${Math.min(options.projectCount, 40)} 个${options.projectTruncated ? "，请继续搜索以缩小范围" : ""}`;
  const toggle = wrapper.querySelector("[data-show-all-projects]");
  if (toggle) toggle.textContent = wrapper.dataset.showAllProjects === "true" ? "只看关联/已选" : "浏览更多项目";
}
function visitResourceSnapshot(wrapper) {
  const companyId = wrapper.querySelector('[data-weekly-field="platform_company_id"]')?.value || "";
  const people = [...wrapper.querySelectorAll("[data-visit-people] input:checked")];
  const projects = selectedVisitProjectEntries(wrapper);
  const customUnit = wrapper.querySelector("[data-visit-custom-unit]")?.value.trim() || "";
  const customPeople = wrapper.querySelector("[data-visit-custom-people]")?.value.trim() || "";
  const customProjects = wrapper.querySelector("[data-visit-custom-projects]")?.value.trim() || "";
  const participants = [...wrapper.querySelectorAll("[data-visit-participants] input:checked")];
  const customParticipants = wrapper.querySelector("[data-visit-custom-participants]")?.value.trim() || "";
  return {
    platform_company_id: companyId,
    unit: platformCompanies().find((company) => company.platform_company_id === companyId)?.["平台公司名称"] || customUnit,
    contact_person_ids: people.map((option) => option.value).join("、"),
    contact_people: combineSelections(people.map((option) => option.dataset.choiceLabel || ""), customPeople),
    project_ids: projects.map((option) => option.id).join("、"),
    project: combineSelections(projects.map((option) => option.name), customProjects),
    participants: combineSelections(participants.map((option) => option.value), customParticipants),
  };
}
function refreshVisitResourceSelectors() {
  [...elements.weeklyVisitRows.querySelectorAll(".weekly-visit-card")].forEach((wrapper) => {
    const snapshot = visitResourceSnapshot(wrapper);
    const companySelect = wrapper.querySelector('[data-weekly-field="platform_company_id"]');
    companySelect.innerHTML = companyOptions(snapshot.platform_company_id);
    refreshVisitDependencies(wrapper, snapshot);
  });
}
function addWeeklyVisitRow(row = {}, options = {}) {
  const wrapper = document.createElement("section");
  wrapper.className = "weekly-visit-card";
  const companyId = row.platform_company_id || "";
  const customUnit = row.unit_custom || (!companyId ? row.unit || "" : "");
  const customPeople = row.contact_people_custom || unmatchedSelections(
    row.contact_people || row.name,
    companyPeople(companyId).map((person) => person["姓名"]),
  );
  const customProjects = row.project_custom || unmatchedSelections(
    row.project,
    state.ledgerProjects.map((project) => project["项目名称"]),
  );
  const selectedParticipants = new Set(splitSelections(row.participants));
  const customParticipants = unmatchedSelections(row.participants, UAD_VISIT_PARTICIPANTS);
  const participantChoices = UAD_VISIT_PARTICIPANTS.map((name) => `<label class="participant-choice"><input type="checkbox" value="${escapeHtml(name)}"${selectedParticipants.has(name) ? " checked" : ""}><span>${escapeHtml(name)}</span></label>`).join("");
  wrapper.innerHTML = `<div class="weekly-project-card-heading"><strong data-weekly-visit-number>拜访</strong><span>拜访与沟通</span></div><div class="weekly-visit-grid">
    <label>接触日期<input data-weekly-field="contact_date" type="date" value="${escapeHtml(row.contact_date || todayText())}"></label>
    <label>平台公司（资源库，可选）<select data-weekly-field="platform_company_id">${companyOptions(companyId)}</select></label>
    <label>其他单位（可手填）<input data-visit-custom-unit placeholder="资源库没有时直接填写单位" value="${escapeHtml(customUnit)}"></label>
    <label>接触方式<select data-weekly-field="contact_method">${contactMethodOptions(row.contact_method || "")}</select></label>
    <div class="visit-multi visit-participants"><span class="visit-multi-title">参与拜访人员（可多选）</span><div class="participant-choice-list" data-visit-participants role="group" aria-label="参与拜访人员">${participantChoices}</div><input data-visit-custom-participants placeholder="其他参与人员，可自行补充" value="${escapeHtml(customParticipants)}"><small>常用人员可直接勾选，其他人员在下方补充</small></div>
    <div class="visit-multi"><span class="visit-multi-title">接触对象（可多选）</span><div class="visit-choice-list" data-visit-people role="group" aria-label="接触对象"></div><input data-visit-custom-people placeholder="资源库没有该人员时直接填写，支持多人" value="${escapeHtml(customPeople)}"><small>可勾选决策链人员，也可直接手填</small></div>
    <div class="visit-multi visit-project-picker"><span class="visit-multi-title">讨论项目（可独立多选）</span><div class="visit-project-toolbar"><input type="search" data-visit-project-search inputmode="search" placeholder="输入项目名称关键词"><button type="button" data-show-all-projects>浏览更多项目</button></div><div data-visit-selected-projects hidden></div><div class="visit-choice-list" data-visit-projects role="group" aria-label="讨论项目"></div><small data-visit-project-summary></small><input data-visit-custom-projects placeholder="未登记项目可手填，多个项目用顿号分隔" value="${escapeHtml(customProjects)}"><small>平台关联和已选项目优先；项目较多时直接搜索</small></div>
    <div class="full-width project-discussions"><div class="project-discussions-heading"><strong>按项目填写讨论内容</strong><span>选择项目后分别填写，生成周报时也会分项目展示</span></div><div data-project-discussions></div></div>
    <label class="full-width visit-general-discussion">其他沟通内容（可选）<textarea data-visit-general-discussion rows="2" placeholder="不对应具体项目的补充信息"></textarea></label>
    <label class="full-width">对项目的影响<textarea data-weekly-field="project_impact" rows="2" placeholder="对项目判断、阶段或决策产生了什么影响">${escapeHtml(row.project_impact || "")}</textarea></label>
    <label class="full-width">下一步行动<textarea data-weekly-field="next_action" rows="2">${escapeHtml(row.next_action || "")}</textarea></label>
  </div><button class="remove-weekly-project" type="button" data-remove-weekly-row>删除拜访记录</button>`;
  initializeVisitProjectSelection(wrapper, row);
  initializeProjectDiscussionDrafts(wrapper, row);
  const companySelect = wrapper.querySelector('[data-weekly-field="platform_company_id"]');
  companySelect.addEventListener("change", () => {
    const snapshot = visitResourceSnapshot(wrapper);
    wrapper.dataset.showAllProjects = "false";
    wrapper.querySelector("[data-visit-project-search]").value = "";
    refreshVisitDependencies(wrapper, { project: snapshot.project, project_ids: snapshot.project_ids });
  });
  wrapper.querySelector("[data-visit-projects]").addEventListener("change", (event) => {
    const option = event.target.closest('input[type="checkbox"]');
    if (!option) return;
    setVisitProjectSelection(wrapper, option.value, option.dataset.choiceLabel || "未命名项目", option.checked);
    const snapshot = visitResourceSnapshot(wrapper);
    refreshVisitDependencies(wrapper, snapshot);
    renderProjectDiscussionInputs(wrapper);
    updateWeeklyVisitCount();
  });
  const projectSearch = wrapper.querySelector("[data-visit-project-search]");
  projectSearch.addEventListener("input", () => {
    clearTimeout(wrapper._projectSearchTimer);
    wrapper._projectSearchTimer = setTimeout(() => refreshVisitDependencies(wrapper, visitResourceSnapshot(wrapper)), 120);
  });
  wrapper.querySelector("[data-show-all-projects]").addEventListener("click", () => {
    wrapper.dataset.showAllProjects = wrapper.dataset.showAllProjects === "true" ? "false" : "true";
    refreshVisitDependencies(wrapper, visitResourceSnapshot(wrapper));
  });
  wrapper.querySelector("[data-visit-custom-projects]").addEventListener("input", () => {
    clearTimeout(wrapper._customProjectTimer);
    wrapper._customProjectTimer = setTimeout(() => renderProjectDiscussionInputs(wrapper), 120);
  });
  refreshVisitDependencies(wrapper, visitResourceSnapshot(wrapper));
  renderProjectDiscussionInputs(wrapper);
  prependWeeklyRow(elements.weeklyVisitRows, wrapper, options);
}

function addCustomWeeklyProjectRow(row = {}, options = {}) {
  const wrapper = document.createElement("section");
  wrapper.className = "weekly-project-row";
  wrapper.dataset.weeklyMode = "custom";
  wrapper.innerHTML = `
    <div class="weekly-project-card-heading"><strong data-weekly-project-number>项目</strong><span>自填项目</span></div>
    <div class="weekly-project-grid">
      <label>项目名称<input data-weekly-field="name" placeholder="项目名称" value="${escapeHtml(row.name || "")}"></label>
      <label>业主单位<input data-weekly-field="owner_org" placeholder="业主单位" value="${escapeHtml(row.owner_org || "")}"></label>
      <label>地区<input data-weekly-field="region" placeholder="地区" value="${escapeHtml(row.region || "")}"></label>
      <label>技术配合组
        <select data-weekly-field="technical_group">${optionHtml(TECHNICAL_GROUP_OPTIONS, row.technical_group || "")}</select>
      </label>
      <label>当前进度
        <select data-weekly-field="progress">${optionHtml(WEEKLY_PROGRESS_OPTIONS, row.progress || "项目接触")}</select>
      </label>
      <label>当前细分阶段
        <select data-weekly-field="detail_stage">${optionHtml(DETAIL_STAGES, row.detail_stage || "线索获取")}</select>
      </label>
      <label>下一节点时间<input data-weekly-field="next_node_time" placeholder="2026-07-05" value="${escapeHtml(row.next_node_time || "")}"></label>
      <label class="full-width">本周进展<textarea data-weekly-field="current_update" rows="3">${escapeHtml(row.current_update || "")}</textarea></label>
      <label class="full-width">备注<textarea data-weekly-field="note" rows="2">${escapeHtml(row.note || "")}</textarea></label>
    </div>
    <button class="remove-weekly-project" type="button" data-remove-weekly-row>删除项目</button>
  `;
  prependWeeklyRow(elements.weeklyProjectRows, wrapper, options);
}

function addWeeklyProjectRow(row = {}, options = {}) {
  addCustomWeeklyProjectRow(row, options);
}

function ledgerProjectOptions(selectedId = "") {
  const prompt = state.ledgerProjects.length ? "请选择台账项目" : "请先保存 GitHub 设置并加载台账";
  const options = [`<option value="">${prompt}</option>`];
  state.ledgerProjects.forEach((project) => {
    const id = String(project.project_id || "");
    const name = String(project["项目名称"] || "");
    options.push(`<option value="${escapeHtml(id)}"${id === selectedId ? " selected" : ""}>${escapeHtml(name)}</option>`);
  });
  return options.join("");
}

function applyLedgerProject(row, projectId) {
  const project = state.ledgerProjects.find((item) => item.project_id === projectId);
  if (!project) return;
  const fields = {
    name: project["项目名称"], owner_org: project["业主单位"], region: project["地区"],
    technical_group: project["技术配合类型"], progress: project["当前进度"],
    detail_stage: project["当前细分阶段"], next_node_time: project["下一节点时间"],
  };
  Object.entries(fields).forEach(([key, value]) => {
    const input = row.querySelector(`[data-weekly-field="${key}"]`);
    if (input) input.value = String(value || "").trim();
  });
}

function addLedgerWeeklyProjectRow(row = {}, options = {}) {
  const wrapper = document.createElement("section");
  wrapper.className = "weekly-project-row";
  wrapper.dataset.weeklyMode = "ledger";
  wrapper.innerHTML = `
    <div class="weekly-project-card-heading"><strong data-weekly-project-number>项目</strong><span>台账项目</span></div>
    <div class="weekly-project-grid" data-weekly-mode="ledger">
      <label class="full-width">台账项目<select data-ledger-project>${ledgerProjectOptions(row.project_id || "")}</select></label>
      <label>项目名称<input data-weekly-field="name" readonly value="${escapeHtml(row.name || "")}"></label>
      <label>业主单位<input data-weekly-field="owner_org" value="${escapeHtml(row.owner_org || "")}"></label>
      <label>地区<input data-weekly-field="region" readonly value="${escapeHtml(row.region || "")}"></label>
      <label>技术配合组<select data-weekly-field="technical_group" disabled>${optionHtml(TECHNICAL_GROUP_OPTIONS, row.technical_group || "")}</select></label>
      <label>当前进度<select data-weekly-field="progress">${optionHtml(WEEKLY_PROGRESS_OPTIONS, row.progress || "项目接触")}</select></label>
      <label>当前细分阶段<select data-weekly-field="detail_stage">${optionHtml(DETAIL_STAGES, row.detail_stage || "线索获取")}</select></label>
      <label>下一节点时间<input data-weekly-field="next_node_time" value="${escapeHtml(row.next_node_time || "")}"></label>
      <label class="full-width">本周进展<textarea data-weekly-field="current_update" rows="3">${escapeHtml(row.current_update || "")}</textarea></label>
      <label class="full-width">备注<textarea data-weekly-field="note" rows="2">${escapeHtml(row.note || "")}</textarea></label>
    </div>
    <button class="remove-weekly-project" type="button" data-remove-weekly-row>删除项目</button>`;
  const selector = wrapper.querySelector("[data-ledger-project]");
  selector.addEventListener("change", () => applyLedgerProject(wrapper, selector.value));
  if (selector.value) applyLedgerProject(wrapper, selector.value);
  prependWeeklyRow(elements.weeklyProjectRows, wrapper, options);
}

async function addLedgerWeeklyProjectRowWithLoad() {
  try {
    if (!state.ledgerProjects.length) {
      showWeeklyResult("正在读取台账项目...", "info");
      const count = await loadLedgerProjects();
      if (!count) {
        showWeeklyResult("没有读到台账项目。请先在本地台账点击“上传台账快照”，再确认 GitHub 设置里的数据仓库是 BD-weekly-data。", "error");
        return;
      }
      showWeeklyResult(`已加载 ${count} 个台账项目。`, "success");
    }
    addLedgerWeeklyProjectRow();
  } catch (error) {
    showWeeklyResult(`台账项目读取失败：${error.message || error}`, "error");
  }
}

function prependWeeklyRow(container, wrapper, options = {}) {
  wrapper.dataset.weeklySequence = String(nextWeeklySequence(container));
  if (options.append) container.appendChild(wrapper);
  else container.prepend(wrapper);
  if (container === elements.weeklyProjectRows) renumberWeeklyProjectRows();
  if (container === elements.weeklyVisitRows) renumberWeeklyVisitRows();
  if (container === elements.weeklyPlanRows) renumberWeeklyPlanItems();
}

function nextWeeklySequence(container) {
  return Math.max(0, ...[...container.children].map((row) => Number(row.dataset.weeklySequence) || 0)) + 1;
}

function rowsByWeeklySequence(container, selector) {
  return [...container.querySelectorAll(selector)].sort((left, right) =>
    (Number(left.dataset.weeklySequence) || 0) - (Number(right.dataset.weeklySequence) || 0));
}

function normalizeWeeklySequence(container, selector, labelSelector, prefix) {
  rowsByWeeklySequence(container, selector).forEach((row, index) => {
    const sequence = index + 1;
    row.dataset.weeklySequence = String(sequence);
    const label = row.querySelector(labelSelector);
    if (label) label.textContent = `${prefix} ${sequence}`;
  });
  scheduleWeeklySectionNav();
}

function renumberWeeklyProjectRows() {
  normalizeWeeklySequence(elements.weeklyProjectRows, ".weekly-project-row", "[data-weekly-project-number]", "项目");
}

function renumberWeeklyVisitRows() {
  normalizeWeeklySequence(elements.weeklyVisitRows, ".weekly-visit-card", "[data-weekly-visit-number]", "拜访");
  updateWeeklyVisitCount();
}

function isFilledVisitRow(row) {
  return [...row.querySelectorAll("input, select, textarea")].some((control) => {
    if (control.matches('[data-weekly-field="contact_date"]')) return false;
    if (control.matches("[data-visit-project-search]")) return false;
    if (control.type === "checkbox" || control.type === "radio") return control.checked;
    return String(control.value || "").trim() !== "";
  });
}

function updateWeeklyVisitCount() {
  const count = [...elements.weeklyVisitRows.querySelectorAll(".weekly-visit-card")].filter(isFilledVisitRow).length;
  if (elements.weeklyVisitCount) elements.weeklyVisitCount.textContent = `拜访 ${count}`;
}

function weeklySectionRows(section) {
  if (section === "visits") return [...elements.weeklyVisitRows.querySelectorAll(".weekly-visit-card")];
  if (section === "plans") return [...elements.weeklyPlanRows.querySelectorAll(".weekly-plan-row")];
  return [...elements.weeklyProjectRows.querySelectorAll(".weekly-project-row")];
}

function weeklyNavItemDetail(section, row) {
  if (section === "projects") return row.querySelector('[data-weekly-field="name"]')?.value.trim() || row.querySelector("[data-ledger-project]")?.selectedOptions?.[0]?.textContent.trim() || "项目名称待填写";
  if (section === "visits") return row.querySelector("[data-visit-custom-unit]")?.value.trim() || row.querySelector('[data-weekly-field="platform_company_id"]')?.selectedOptions?.[0]?.textContent.trim() || row.querySelector("[data-visit-custom-people]")?.value.trim() || "拜访对象待填写";
  return weeklyPlanProjectName(row) || "综合工作";
}

function renderWeeklySectionNav() {
  if (!elements.weeklyNavItems) return;
  const sections = {
    projects: {title: "项目推进", prefix: "项目", count: "weeklyProjectNavCount"},
    visits: {title: "本周拜访", prefix: "拜访", count: "weeklyVisitNavCount"},
    plans: {title: "下周计划", prefix: "计划", count: "weeklyPlanNavCount"},
  };
  Object.entries(sections).forEach(([key, config]) => {
    const counter = document.getElementById(config.count);
    if (counter) counter.textContent = String(weeklySectionRows(key).length);
  });
  const config = sections[state.activeWeeklySection] || sections.projects;
  const rows = weeklySectionRows(state.activeWeeklySection);
  elements.weeklyNavSummaryTitle.textContent = config.title;
  elements.weeklyNavItems.innerHTML = rows.length ? rows.map((row, index) => {
    const summary = weeklyNavItemDetail(state.activeWeeklySection, row);
    if (state.activeWeeklySection === "plans") {
      return `<button type="button" data-weekly-nav-index="${index}"><span>${escapeHtml(summary)}</span><small>${config.prefix} ${index + 1}</small></button>`;
    }
    const detail = summary.replace(/^选择[^｜]*$/, "");
    return `<button type="button" data-weekly-nav-index="${index}"><span>${config.prefix} ${index + 1}</span><small>${escapeHtml(detail || `${config.prefix}内容待填写`)}</small></button>`;
  }).join("") : `<p>暂无${config.title}内容。</p>`;
}

function setWeeklySection(section, options = {}) {
  if (!['projects', 'visits', 'plans'].includes(section)) section = "projects";
  state.activeWeeklySection = section;
  document.querySelectorAll("[data-weekly-section-panel]").forEach((panel) => { panel.hidden = panel.dataset.weeklySectionPanel !== section; });
  elements.weeklySectionTabs?.querySelectorAll("[data-weekly-section]").forEach((button) => button.classList.toggle("active", button.dataset.weeklySection === section));
  try { localStorage.setItem("bd-weekly-active-section", section); } catch {}
  renderWeeklySectionNav();
  if (options.scroll) document.querySelector(`[data-weekly-section-panel="${section}"]`)?.scrollIntoView({behavior: "smooth", block: "start"});
}

let weeklyNavRenderFrame = 0;
function scheduleWeeklySectionNav() {
  cancelAnimationFrame(weeklyNavRenderFrame);
  weeklyNavRenderFrame = requestAnimationFrame(renderWeeklySectionNav);
}

function setupWeeklySectionNavigation() {
  let initial = "projects";
  try { initial = localStorage.getItem("bd-weekly-active-section") || initial; } catch {}
  elements.weeklySectionTabs?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-weekly-section]");
    if (button) setWeeklySection(button.dataset.weeklySection, {scroll: true});
  });
  elements.weeklyNavItems?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-weekly-nav-index]");
    if (!button) return;
    const row = weeklySectionRows(state.activeWeeklySection)[Number(button.dataset.weeklyNavIndex)];
    row?.scrollIntoView({behavior: "smooth", block: "start"});
    row?.querySelector("input:not([type=hidden]), select, textarea")?.focus({preventScroll: true});
  });
  [elements.weeklyProjectRows, elements.weeklyVisitRows, elements.weeklyPlanRows].forEach((container) => {
    container.addEventListener("input", scheduleWeeklySectionNav);
    container.addEventListener("change", scheduleWeeklySectionNav);
  });
  setWeeklySection(initial);
}

function renderWeeklyPayload(payload) {
  elements.weeklyTitleInput.value = payload.title || mondayReportTitle();
  elements.weeklyVisitRows.innerHTML = "";
  elements.weeklyProjectRows.innerHTML = "";
  elements.weeklyPlanRows.innerHTML = "";
  const visits = Array.isArray(payload.visits) && payload.visits.length ? payload.visits : [{}];
  const projects = Array.isArray(payload.projects) && payload.projects.length ? payload.projects : [{}];
  const planItems = Array.isArray(payload.next_week_plan) && payload.next_week_plan.length ? payload.next_week_plan : [""];
  visits.forEach((visit) => addWeeklyVisitRow(visit, { append: true }));
  projects.forEach((project) => addCustomWeeklyProjectRow(project, { append: true }));
  planItems.forEach((item) => addWeeklyPlanItem(item, { append: true }));
}

function projectIdFromPlanItem(item = {}) {
  if (item.project_id) return String(item.project_id);
  return String(state.ledgerProjects.find((project) => String(project["项目名称"] || "") === String(item.project || ""))?.project_id || "");
}

function planCompanyOptions(projectId, selectedId = "", fallbackName = "") {
  const linkedIds = new Set(projectCompanies(projectId).map((company) => String(company.platform_company_id || "")));
  const fallback = fallbackName && !selectedId ? `<option value="" selected>${escapeHtml(fallbackName)}（旧记录）</option>` : "";
  const prompt = projectId ? "选择平台公司（项目关联项优先）" : "选择平台公司（项目可不选）";
  return `<option value="">${prompt}</option>${fallback}${platformCompanyOptionGroups(selectedId, linkedIds)}`;
}

function planPeopleOptions(companyId, item = {}) {
  const selectedIds = new Set(splitSelections(item.contact_person_ids));
  const selectedNames = new Set(splitSelections(item.contact_people));
  return companyPeople(companyId).map((person) => {
    const id = String(person.item_id || person["姓名"] || "");
    const name = String(person["姓名"] || "姓名待补充");
    const checked = selectedIds.has(id) || selectedNames.has(name);
    return `<label class="visit-choice"><input type="checkbox" value="${escapeHtml(id)}" data-choice-label="${escapeHtml(name)}"${checked ? " checked" : ""}><span><strong>${escapeHtml(name)}</strong>${person["决策角色"] ? `<small>${escapeHtml(person["决策角色"])}</small>` : ""}</span></label>`;
  }).join("");
}

function refreshPlanDependencies(wrapper, item = {}, resetCompany = false) {
  const projectSelect = wrapper.querySelector("[data-weekly-plan-project-id]");
  const projectId = projectSelect?.value || "";
  const companySelect = wrapper.querySelector("[data-weekly-plan-company-id]");
  const selectedCompanyId = resetCompany ? "" : (item.platform_company_id || companySelect?.value || "");
  const customCompany = wrapper.querySelector("[data-weekly-plan-custom-company]")?.value.trim() || "";
  const fallbackCompany = customCompany ? "" : (item.platform_company || item.unit || "");
  if (companySelect) companySelect.innerHTML = planCompanyOptions(projectId, selectedCompanyId, fallbackCompany);
  const companyId = companySelect?.value || "";
  const peopleList = wrapper.querySelector("[data-weekly-plan-people]");
  if (peopleList) {
    const people = planPeopleOptions(companyId, resetCompany ? {} : item);
    peopleList.innerHTML = people || `<span class="visit-choice-empty">${companyId ? "该平台尚未录入人员" : "请先选择关联平台"}</span>`;
  }
}

function weeklyPlanProjectName(wrapper) {
  const projectId = wrapper.querySelector("[data-weekly-plan-project-id]")?.value;
  const selectedName = projectId && state.ledgerProjects.find((project) => String(project.project_id || "") === projectId)?.["项目名称"];
  return selectedName || wrapper.querySelector("[data-weekly-plan-custom-project]")?.value.trim() || wrapper.dataset.fallbackProject || "";
}

function updateWeeklyPlanHeading(wrapper) {
  wrapper.querySelector("[data-weekly-plan-heading]").textContent = weeklyPlanProjectName(wrapper) || "综合工作";
}

function planResourceSnapshot(wrapper) {
  const projectId = wrapper.querySelector("[data-weekly-plan-project-id]")?.value || "";
  const companyId = wrapper.querySelector("[data-weekly-plan-company-id]")?.value || "";
  const customCompany = wrapper.querySelector("[data-weekly-plan-custom-company]")?.value.trim() || "";
  const people = selectedOptionData(wrapper.querySelector("[data-weekly-plan-people]"));
  return {
    project_id: projectId,
    project: weeklyPlanProjectName(wrapper),
    platform_company_id: companyId,
    platform_company: platformCompanies().find((company) => String(company.platform_company_id || "") === companyId)?.["平台公司名称"] || customCompany || wrapper.dataset.fallbackCompany || "",
    contact_person_ids: people.ids.join("、"),
    contact_people: people.names.join("、") || wrapper.dataset.fallbackPeople || "",
  };
}

function refreshPlanResourceSelectors() {
  [...elements.weeklyPlanRows.querySelectorAll(".weekly-plan-row")].forEach((wrapper) => {
    const snapshot = planResourceSnapshot(wrapper);
    const projectSelect = wrapper.querySelector("[data-weekly-plan-project-id]");
    const resolvedProjectId = snapshot.project_id || projectIdFromPlanItem(snapshot);
    projectSelect.innerHTML = ledgerProjectOptions(resolvedProjectId);
    refreshPlanDependencies(wrapper, { ...snapshot, project_id: resolvedProjectId });
    updateWeeklyPlanHeading(wrapper);
  });
  scheduleWeeklySectionNav();
}

function addWeeklyPlanItem(value = "", options = {}) {
  const item = value && typeof value === "object" ? value : { project: "", work: value || "" };
  const projectId = projectIdFromPlanItem(item);
  const companyId = String(item.platform_company_id || "");
  const hasKnownCompany = platformCompanies().some((company) => String(company.platform_company_id || "") === companyId);
  const customProject = projectId ? "" : (item.project || "");
  const customCompany = hasKnownCompany ? "" : (item.platform_company || item.unit || "");
  const wrapper = document.createElement("section");
  wrapper.className = "weekly-plan-row";
  wrapper.dataset.fallbackProject = item.project || "";
  wrapper.dataset.fallbackCompany = item.platform_company || item.unit || "";
  wrapper.dataset.fallbackPeople = item.contact_people || "";
  wrapper.innerHTML = `
    <div class="weekly-plan-heading"><strong class="weekly-work-index"></strong><strong data-weekly-plan-heading></strong></div>
    <div class="weekly-plan-grid">
      <label>关联项目（可选）<select data-weekly-plan-project-id>${ledgerProjectOptions(projectId)}</select></label>
      <label>关联平台（可独立选择）<select data-weekly-plan-company-id>${planCompanyOptions(projectId, companyId, hasKnownCompany ? (item.platform_company || item.unit || "") : "")}</select></label>
      <label>其他项目（可手填）<input data-weekly-plan-custom-project placeholder="台账没有时直接填写项目" value="${escapeHtml(customProject)}"></label>
      <label>其他平台/单位（可手填）<input data-weekly-plan-custom-company placeholder="资源库没有时直接填写单位" value="${escapeHtml(customCompany)}"></label>
      <div class="visit-multi"><span class="visit-multi-title">关联人员（可多选）</span><div class="visit-choice-list plan-people-list" data-weekly-plan-people role="group" aria-label="关联人员"></div></div>
      <label class="full-width">工作内容<textarea data-weekly-plan-item rows="3" placeholder="填写下周需要推进的具体工作">${escapeHtml(item.work || "")}</textarea></label>
    </div>
    <button type="button" class="remove-weekly-project" data-remove-weekly-plan>删除下周工作</button>
  `;
  const projectSelect = wrapper.querySelector("[data-weekly-plan-project-id]");
  const companySelect = wrapper.querySelector("[data-weekly-plan-company-id]");
  projectSelect.addEventListener("change", () => {
    const snapshot = planResourceSnapshot(wrapper);
    wrapper.dataset.fallbackProject = "";
    refreshPlanDependencies(wrapper, { ...snapshot, project_id: projectSelect.value });
    updateWeeklyPlanHeading(wrapper);
  });
  wrapper.querySelector("[data-weekly-plan-custom-project]").addEventListener("input", () => {
    wrapper.dataset.fallbackProject = "";
    updateWeeklyPlanHeading(wrapper);
  });
  companySelect.addEventListener("change", () => {
    wrapper.dataset.fallbackCompany = "";
    wrapper.dataset.fallbackPeople = "";
    refreshPlanDependencies(wrapper);
  });
  refreshPlanDependencies(wrapper, item);
  updateWeeklyPlanHeading(wrapper);
  prependWeeklyRow(elements.weeklyPlanRows, wrapper, options);
}

function addWeeklyWorkItem(container, value = "") {
  const item = document.createElement("div");
  item.className = "weekly-work-item";
  item.innerHTML = `
    <span class="weekly-work-index"></span>
    <input data-weekly-work-item placeholder="下周工作" value="${escapeHtml(value || "")}">
    <button type="button" data-remove-weekly-work>删除</button>
  `;
  container.appendChild(item);
  renumberWeeklyWorkItems(container);
}

function renumberWeeklyWorkItems(container) {
  [...container.querySelectorAll(".weekly-work-item")].forEach((item, index) => {
    item.querySelector(".weekly-work-index").textContent = `${index + 1}.`;
  });
}

function renumberWeeklyPlanItems() {
  normalizeWeeklySequence(elements.weeklyPlanRows, ".weekly-plan-row", ".weekly-work-index", "计划");
}

function collectWeeklyRows(container) {
  return [...container.children].sort((left, right) =>
    (Number(left.dataset.weeklySequence) || 0) - (Number(right.dataset.weeklySequence) || 0)).map((row) => {
    const values = {};
    row.querySelectorAll("[data-weekly-field]").forEach((input) => {
      values[input.dataset.weeklyField] = input.value.trim();
    });
    const ledgerProject = row.querySelector("[data-ledger-project]");
    if (ledgerProject?.value) values.project_id = ledgerProject.value;
    const workItems = [...row.querySelectorAll("[data-weekly-work-item]")]
      .map((input) => input.value.trim())
      .filter(Boolean);
    if (workItems.length) {
      values.next_week_work = workItems;
    }
    return values;
  }).filter((row) => Object.values(row).some((value) => Array.isArray(value) ? value.length : Boolean(value)));
}

function selectedOptionData(control) {
  if (!control) return { ids: [], names: [] };
  const options = control.selectedOptions
    ? Array.from(control.selectedOptions).filter((option) => !option.disabled && option.value)
    : Array.from(control.querySelectorAll('input[type="checkbox"]:checked')).filter((option) => !option.disabled && option.value);
  return {
    ids: options.map((option) => option.value),
    names: options.map((option) => option.dataset.choiceLabel || option.textContent?.split("｜")[0].trim() || ""),
  };
}

function collectWeeklyVisits() {
  return rowsByWeeklySequence(elements.weeklyVisitRows, ".weekly-visit-card").map((row) => {
    const values = {};
    row.querySelectorAll("[data-weekly-field]").forEach((input) => { values[input.dataset.weeklyField] = input.value.trim(); });
    Object.assign(values, visitResourceSnapshot(row));
    values.project_discussions = [...row.querySelectorAll("[data-project-discussion-name]")].map((input) => ({
      project_id: input.dataset.projectDiscussionId || "",
      name: input.dataset.projectDiscussionName || "",
      discussion: input.value.trim(),
    })).filter((item) => item.name && item.discussion);
    values.general_discussion = row.querySelector("[data-visit-general-discussion]")?.value.trim() || "";
    values.discussion = [
      ...values.project_discussions.map((item) => `【${item.name}】${item.discussion}`),
      values.general_discussion ? `【其他】${values.general_discussion}` : "",
    ].filter(Boolean).join("\n");
    const meaningful = [values.platform_company_id, values.unit, values.contact_people, values.participants, values.project, values.contact_method, values.discussion, values.project_impact, values.next_action].some(Boolean);
    if (!meaningful) return null;
    values.is_effective = values.unit && values.contact_people && values.participants && values.contact_method && (values.discussion || values.project_impact) && values.next_action ? "是" : "否";
    return values;
  }).filter(Boolean);
}

function collectWeeklyForm(status = "draft") {
  return {
    title: elements.weeklyTitleInput.value.trim() || mondayReportTitle(),
    status,
    import_now: false,
    visits: collectWeeklyVisits(),
    projects: collectWeeklyRows(elements.weeklyProjectRows),
    next_week_plan: rowsByWeeklySequence(elements.weeklyPlanRows, ".weekly-plan-row")
      .map((row) => ({
        ...planResourceSnapshot(row),
        work: row.querySelector("[data-weekly-plan-item]")?.value.trim() || "",
      }))
      .filter((item) => item.project || item.platform_company || item.contact_people || item.work),
  };
}

function validateWeeklyProjectRows(status) {
  if (status !== "completed") return true;
  const missing = [...elements.weeklyProjectRows.querySelectorAll('[data-weekly-mode="ledger"]')]
    .find((row) => !row.querySelector("[data-ledger-project]")?.value);
  if (!missing) return true;
  const selector = missing.querySelector("[data-ledger-project]");
  selector.focus();
  showWeeklyResult("请选择台账项目后再完成本周小结。", "error");
  return false;
}

async function saveWeeklyForm(status = "draft") {
  const button = status === "completed" ? elements.completeWeeklyButton : elements.saveWeeklyDraftButton;
  button.disabled = true;
  showWeeklyResult(status === "completed" ? "正在保存完成稿..." : "正在暂存草稿...", "info");
  try {
    if (!validateWeeklyProjectRows(status)) return;
    const payload = collectWeeklyForm(status);
    if (isGitHubSaveMode()) {
      const data = await saveWeeklyToGitHub(payload);
      if (status === "completed") {
        try {
          const result = await updateLedgerFromWeeklyPayload(payload, collectGitHubSettings());
          const skipped = result.skipped.length ? `；跳过 ${result.skipped.length} 个无法匹配的项目：${result.skipped.join("、")}` : "";
          const visits = `；同步 ${result.syncedVisits || 0} 次拜访（${result.syncedContactRows || 0} 条联系人记录）`;
          const unmatched = result.unmatchedVisits?.length ? `；另有 ${result.unmatchedVisits.length} 次拜访待确认平台单位` : "";
          const projects = result.updated ? `自动导入进度到 ${result.updated} 个台账项目` : "没有匹配到已有台账项目，未导入进度";
          const hasWarning = result.skipped.length || result.unmatchedVisits?.length || !result.updated;
          showWeeklyResult(`已完成并保存到 GitHub：${data.file}；${projects}${visits}${unmatched}${skipped}。`, hasWarning ? "warning" : "success");
        } catch (error) {
          showWeeklyResult(`周报已完成并保存到 GitHub：${data.file}；但台账自动同步失败：${error.message || error}。可到项目台账点击“进度导入”补同步。`, "warning");
        }
      } else {
        showWeeklyResult(`已暂存到 GitHub：${data.file}。`, "success");
      }
      return;
    }
    const response = await fetch("/api/weekly/form", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      showWeeklyResult(`保存失败：${await responseErrorMessage(response)}`, "error");
      return;
    }
    const data = await response.json();
    showWeeklyResult(status === "completed" ? `已完成：${data.file}。台账导入时会读取这份小结。` : `已暂存：${data.file}。`, "success");
  } catch (error) {
    showWeeklyResult(`保存失败：${error.message || error}`, "error");
  } finally {
    button.disabled = false;
  }
}

async function setupWeeklyInput() {
  loadGitHubSettings();
  elements.weeklyTitleInput.value = mondayReportTitle();
  addLedgerWeeklyProjectRow();
  addWeeklyPlanItem();
  if (isGitHubSaveMode()) {
    if (collectGitHubSettings().token) {
      try {
        const count = await loadLedgerProjects();
        if (count) {
          showWeeklyResult(`已加载 ${count} 个台账项目。`, "success");
        }
        await loadWeeklyFromGitHub();
        if (!elements.weeklyVisitRows.children.length) addWeeklyVisitRow();
      } catch (error) {
        showWeeklyResult(`GitHub 读取失败：${error.message || error}`, "error");
        addWeeklyVisitRow();
      }
    } else {
      addWeeklyVisitRow();
      showWeeklyResult("当前为 GitHub 保存模式。第一次使用请填写 token 并保存设置。", "info");
    }
  }
}

elements.addWeeklyVisitButton.addEventListener("click", () => addWeeklyVisitRow());
elements.refreshWeeklyResourcesButton.addEventListener("click", () => refreshWeeklyResources());
elements.addLedgerWeeklyProjectButton.addEventListener("click", addLedgerWeeklyProjectRowWithLoad);
elements.addCustomWeeklyProjectButton.addEventListener("click", () => addCustomWeeklyProjectRow());
elements.addWeeklyPlanButton.addEventListener("click", () => addWeeklyPlanItem());
elements.saveGithubSettingsButton.addEventListener("click", saveGitHubSettings);
elements.saveWeeklyDraftButton.addEventListener("click", () => saveWeeklyForm("draft"));
elements.completeWeeklyButton.addEventListener("click", () => saveWeeklyForm("completed"));

elements.weeklyInputPanel.addEventListener("click", (event) => {
  const addWorkButton = event.target.closest("[data-add-weekly-work]");
  if (addWorkButton) {
    const list = addWorkButton.closest(".weekly-work-items")?.querySelector(".weekly-work-list");
    if (list) addWeeklyWorkItem(list);
    return;
  }
  const removeWorkButton = event.target.closest("[data-remove-weekly-work]");
  if (removeWorkButton) {
    const list = removeWorkButton.closest(".weekly-work-list");
    removeWorkButton.closest(".weekly-work-item")?.remove();
    if (list) renumberWeeklyWorkItems(list);
    return;
  }
  const removePlanButton = event.target.closest("[data-remove-weekly-plan]");
  if (removePlanButton) {
    removePlanButton.closest(".weekly-plan-row")?.remove();
    if (!elements.weeklyPlanRows.children.length) addWeeklyPlanItem();
    renumberWeeklyPlanItems();
    return;
  }
  const button = event.target.closest("[data-remove-weekly-row]");
  if (!button) return;
  button.closest(".weekly-row, .weekly-project-row, .weekly-visit-card")?.remove();
  renumberWeeklyProjectRows();
  renumberWeeklyVisitRows();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshWeeklyResources({ silent: true });
});

elements.weeklyVisitRows.addEventListener("input", updateWeeklyVisitCount);
elements.weeklyVisitRows.addEventListener("change", updateWeeklyVisitCount);

window.addEventListener("error", (event) => {
  showWeeklyResult(`页面脚本出错：${event.message || "未知错误"}。请刷新页面后再试。`, "error");
});

window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason?.message || event.reason || "未知错误";
  showWeeklyResult(`页面请求出错：${reason}。请刷新页面后再试。`, "error");
});

setupWeeklySectionNavigation();
setupWeeklyInput();
