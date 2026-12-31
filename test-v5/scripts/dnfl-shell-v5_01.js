/* ==========================================================================
   DNFL Master MFL Shell & Navigation Enhancements (dnfl-shell-v5_01.js)
   Duke Networking Fantasy League (DNFL)
   ========================================================================== */

(function (window, document) {
    'use strict';

    const SHELL_VERSION = '5.0.1';
    const tag = `[DNFL Shell v${SHELL_VERSION}]`;

    // =========================================================================
    // 1. Future Navigation & Menu Override Configuration
    // =========================================================================
    const NAV_CONFIG = {
        brandLabel: 'DNFL',
        // Reserved for future custom menu structure, link overrides, & ordering
        customLinks: [],
        categoryIcons: {
            'home': 'fa-house',
            'league': 'fa-trophy',
            'my team': 'fa-shirt',
            'teams': 'fa-users',
            'reports': 'fa-chart-bar',
            'standings': 'fa-list-ol',
            'players': 'fa-user-group',
            'draft': 'fa-clipboard-list',
            'history': 'fa-clock-rotate-left',
            'commish': 'fa-shield-halved',
            'commissioner': 'fa-shield-halved',
            'help': 'fa-circle-question',
            'for owners': 'fa-user-gear'
        }
    };

    // =========================================================================
    // 2. MFL Context Helpers
    // =========================================================================
    function getMflContext() {
        const baseUrl = (typeof window.baseURLDynamic === 'string' && window.baseURLDynamic)
            ? window.baseURLDynamic.replace(/\/$/, '')
            : window.location.origin;

        const yearMatch = window.location.pathname.match(/\/(\d{4})\//);
        const year = (typeof window.year !== 'undefined' && window.year)
            ? String(window.year)
            : (yearMatch ? yearMatch[1] : String(new Date().getFullYear()));

        const leagueParamMatch = window.location.search.match(/[?&]L=(\d+)/i)
            || window.location.pathname.match(/\/home\/(\d+)/i);
        const leagueId = (typeof window.league_id !== 'undefined' && window.league_id)
            ? String(window.league_id)
            : (leagueParamMatch ? leagueParamMatch[1] : '');

        const homeUrl = leagueId
            ? `${baseUrl}/${year}/home/${leagueId}`
            : `${baseUrl}/`;

        return { baseUrl, year, leagueId, homeUrl };
    }

    function getCategoryIcon(label) {
        const key = (label || '').trim().toLowerCase();
        if (NAV_CONFIG.categoryIcons[key]) {
            return NAV_CONFIG.categoryIcons[key];
        }
        for (const pattern in NAV_CONFIG.categoryIcons) {
            if (key.includes(pattern)) {
                return NAV_CONFIG.categoryIcons[pattern];
            }
        }
        return 'fa-folder-open';
    }

    // =========================================================================
    // 3. Popover & Drawer State Management
    // =========================================================================
    function closeAllPopovers(exceptPopover) {
        document.querySelectorAll('.dnfl-util-popover.is-open').forEach((pop) => {
            if (pop !== exceptPopover) {
                pop.classList.remove('is-open');
            }
        });
        document.querySelectorAll('.dnfl-util-btn.is-active').forEach((btn) => {
            const parent = btn.closest('.dnfl-util-item, .dnfl-nav-utilities, .dnfl-mobile-right');
            const openPop = parent ? parent.querySelector('.dnfl-util-popover.is-open') : null;
            if (!openPop || openPop !== exceptPopover) {
                btn.classList.remove('is-active');
                btn.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function bindPopoverToggle(btn, popover) {
        if (!btn || !popover) return;
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const willOpen = !popover.classList.contains('is-open');
            closeAllPopovers(willOpen ? popover : null);
            popover.classList.toggle('is-open', willOpen);
            btn.classList.toggle('is-active', willOpen);
            btn.setAttribute('aria-expanded', String(willOpen));

            if (willOpen) {
                const input = popover.querySelector('input[type="text"]');
                if (input) {
                    setTimeout(() => input.focus(), 20);
                }
            }
        });
    }

    // =========================================================================
    // 4. User Welcome / Account Links Loader
    // =========================================================================
    function renderAccountLinks(listEl, headerEl, links, greetingText) {
        if (!listEl) return;
        if (headerEl && greetingText) {
            headerEl.textContent = greetingText;
        }
        listEl.innerHTML = '';

        if (!links || links.length === 0) {
            const li = document.createElement('li');
            const a = document.createElement('a');
            const ctx = getMflContext();
            a.href = ctx.leagueId
                ? `${ctx.baseUrl}/${ctx.year}/login?L=${ctx.leagueId}`
                : `${ctx.baseUrl}/${ctx.year}/login`;
            a.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i><span>Sign In</span>';
            li.appendChild(a);
            listEl.appendChild(li);
            return;
        }

        links.forEach((item) => {
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = item.href;
            if (item.target) a.target = item.target;
            a.innerHTML = `<i class="fa-solid fa-angle-right" aria-hidden="true"></i><span></span>`;
            a.querySelector('span').textContent = item.label;
            li.appendChild(a);
            listEl.appendChild(li);
        });
    }

    async function populateAccountMenus(accountContainers) {
        if (!accountContainers || accountContainers.length === 0) return;

        // 1. Check existing .pageheader .welcome DOM first
        const domWelcome = document.querySelector('.pageheader .welcome');
        const domLinks = domWelcome
            ? Array.from(domWelcome.querySelectorAll('a')).map((a) => ({
                href: a.getAttribute('href') || '#',
                label: (a.textContent || '').trim(),
                target: a.getAttribute('target') || ''
            })).filter((l) => l.label)
            : [];

        let greeting = 'Account & Settings';
        if (domWelcome) {
            const boldEl = domWelcome.querySelector('b, strong');
            if (boldEl && boldEl.textContent.trim()) {
                greeting = boldEl.textContent.trim();
            }
        }

        if (domLinks.length > 0) {
            accountContainers.forEach(({ listEl, headerEl }) => {
                renderAccountLinks(listEl, headerEl, domLinks, greeting);
            });
            return;
        }

        // 2. Fallback: fetch ?MODULE=WELCOME
        const ctx = getMflContext();
        if (!ctx.leagueId) {
            accountContainers.forEach(({ listEl, headerEl }) => {
                renderAccountLinks(listEl, headerEl, [], greeting);
            });
            return;
        }

        try {
            const resp = await fetch(`${ctx.baseUrl}/${ctx.year}/home/${ctx.leagueId}?MODULE=WELCOME`, {
                credentials: 'same-origin'
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const html = await resp.text();
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const fetchedLinks = Array.from(doc.querySelectorAll('#welcome td a')).map((a) => ({
                href: a.getAttribute('href') || '#',
                label: (a.textContent || '').trim(),
                target: a.getAttribute('target') || ''
            })).filter((l) => l.label);

            const fetchedBold = doc.querySelector('#welcome td b, #welcome td strong');
            if (fetchedBold && fetchedBold.textContent.trim()) {
                greeting = fetchedBold.textContent.trim();
            }

            accountContainers.forEach(({ listEl, headerEl }) => {
                renderAccountLinks(listEl, headerEl, fetchedLinks, greeting);
            });
        } catch (err) {
            console.warn(`${tag} Could not load ?MODULE=WELCOME links:`, err);
            accountContainers.forEach(({ listEl, headerEl }) => {
                renderAccountLinks(listEl, headerEl, [], greeting);
            });
        }
    }

    // =========================================================================
    // 5. Utility Popover Builder (Shared by Desktop & Mobile)
    // =========================================================================
    function buildUtilityControls(ctx) {
        // Player Search Control
        const searchBtn = document.createElement('button');
        searchBtn.type = 'button';
        searchBtn.className = 'dnfl-util-btn';
        searchBtn.title = 'Search Players';
        searchBtn.setAttribute('aria-label', 'Search Players');
        searchBtn.setAttribute('aria-expanded', 'false');
        searchBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>';

        const searchPopover = document.createElement('div');
        searchPopover.className = 'dnfl-util-popover';

        const searchForm = document.createElement('form');
        searchForm.className = 'dnfl-search-form';
        searchForm.method = 'get';
        searchForm.action = `${ctx.baseUrl}/${ctx.year}/player_search`;

        if (ctx.leagueId) {
            const hiddenLeague = document.createElement('input');
            hiddenLeague.type = 'hidden';
            hiddenLeague.name = 'L';
            hiddenLeague.value = ctx.leagueId;
            searchForm.appendChild(hiddenLeague);
        }

        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.name = 'NAME';
        searchInput.placeholder = 'Search players...';
        searchInput.setAttribute('aria-label', 'Player name');

        const searchSubmit = document.createElement('button');
        searchSubmit.type = 'submit';
        searchSubmit.textContent = 'Go';

        searchForm.appendChild(searchInput);
        searchForm.appendChild(searchSubmit);
        searchPopover.appendChild(searchForm);

        bindPopoverToggle(searchBtn, searchPopover);

        // User Account / Settings Control
        const accountBtn = document.createElement('button');
        accountBtn.type = 'button';
        accountBtn.className = 'dnfl-util-btn';
        accountBtn.title = 'Account & Settings';
        accountBtn.setAttribute('aria-label', 'Account & Settings');
        accountBtn.setAttribute('aria-expanded', 'false');
        accountBtn.innerHTML = '<i class="fa-solid fa-user-gear" aria-hidden="true"></i>';

        const accountPopover = document.createElement('div');
        accountPopover.className = 'dnfl-util-popover';

        const accountHeader = document.createElement('div');
        accountHeader.className = 'dnfl-account-header';
        accountHeader.textContent = 'Account & Settings';

        const accountList = document.createElement('ul');
        accountList.className = 'dnfl-account-links';

        accountPopover.appendChild(accountHeader);
        accountPopover.appendChild(accountList);

        bindPopoverToggle(accountBtn, accountPopover);

        return {
            searchBtn,
            searchPopover,
            accountBtn,
            accountPopover,
            accountHeader,
            accountList
        };
    }

    // =========================================================================
    // 6. 2-Level Mobile Split Drawer Builder
    // =========================================================================
    function buildMobileShell(menuEl, desktopList, ctx, accountContainers) {
        if (menuEl.querySelector('.dnfl-mobile-bar')) return;

        // Mobile Top Bar
        const mobileBar = document.createElement('div');
        mobileBar.className = 'dnfl-mobile-bar';

        const mobileLeft = document.createElement('div');
        mobileLeft.className = 'dnfl-mobile-left';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'dnfl-mobile-toggle';
        toggleBtn.setAttribute('aria-label', 'Toggle navigation menu');
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';

        const mobileBrand = document.createElement('a');
        mobileBrand.className = 'dnfl-mobile-brand';
        mobileBrand.href = ctx.homeUrl;
        mobileBrand.textContent = NAV_CONFIG.brandLabel;

        mobileLeft.appendChild(toggleBtn);
        mobileLeft.appendChild(mobileBrand);

        const mobileRight = document.createElement('div');
        mobileRight.className = 'dnfl-mobile-right';

        const mobileUtils = buildUtilityControls(ctx);
        mobileRight.appendChild(mobileUtils.searchBtn);
        mobileRight.appendChild(mobileUtils.searchPopover);
        mobileRight.appendChild(mobileUtils.accountBtn);
        mobileRight.appendChild(mobileUtils.accountPopover);

        accountContainers.push({
            listEl: mobileUtils.accountList,
            headerEl: mobileUtils.accountHeader
        });

        mobileBar.appendChild(mobileLeft);
        mobileBar.appendChild(mobileRight);

        // 2-Level Split Drawer
        const drawer = document.createElement('div');
        drawer.className = 'dnfl-mobile-drawer';
        drawer.setAttribute('aria-hidden', 'true');

        const rail = document.createElement('div');
        rail.className = 'dnfl-mobile-rail';

        const panel = document.createElement('div');
        panel.className = 'dnfl-mobile-panel';

        const panelTitle = document.createElement('div');
        panelTitle.className = 'dnfl-mobile-panel-title';

        const panelList = document.createElement('ul');
        panelList.className = 'dnfl-mobile-panel-list';

        panel.appendChild(panelTitle);
        panel.appendChild(panelList);
        drawer.appendChild(rail);
        drawer.appendChild(panel);

        // Extract Top-Level Categories from MFL Menu
        const topItems = Array.from(desktopList.children).filter(
            (li) => li.tagName === 'LI'
                && !li.classList.contains('dnfl-nav-brand')
                && !li.classList.contains('dnfl-nav-utilities')
                && !li.classList.contains('mfl-icon')
                && !li.classList.contains('player-search')
        );

        function renderPanel(categoryLi) {
            const topAnchor = categoryLi.querySelector(':scope > a');
            const categoryLabel = topAnchor ? topAnchor.textContent.trim() : 'Menu';
            panelTitle.textContent = categoryLabel;
            panelList.innerHTML = '';

            const subUl = categoryLi.querySelector(':scope > ul');
            if (!subUl) {
                if (topAnchor) {
                    const li = document.createElement('li');
                    const a = document.createElement('a');
                    a.href = topAnchor.getAttribute('href') || '#';
                    a.textContent = categoryLabel;
                    li.appendChild(a);
                    panelList.appendChild(li);
                }
                return;
            }

            Array.from(subUl.children).forEach((subLi) => {
                if (subLi.tagName !== 'LI') return;
                const subAnchor = subLi.querySelector(':scope > a');
                const nestedUl = subLi.querySelector(':scope > ul');

                if (nestedUl) {
                    const labelLi = document.createElement('li');
                    labelLi.className = 'dnfl-mobile-sublabel';
                    labelLi.textContent = subAnchor ? subAnchor.textContent.trim() : '';
                    panelList.appendChild(labelLi);

                    Array.from(nestedUl.querySelectorAll(':scope > li > a')).forEach((nestedA) => {
                        const nLi = document.createElement('li');
                        nLi.className = 'dnfl-mobile-nested';
                        const a = document.createElement('a');
                        a.href = nestedA.getAttribute('href') || '#';
                        a.textContent = nestedA.textContent.trim();
                        nLi.appendChild(a);
                        panelList.appendChild(nLi);
                    });
                } else if (subAnchor) {
                    const li = document.createElement('li');
                    const a = document.createElement('a');
                    a.href = subAnchor.getAttribute('href') || '#';
                    a.textContent = subAnchor.textContent.trim();
                    li.appendChild(a);
                    panelList.appendChild(li);
                }
            });
        }

        topItems.forEach((categoryLi, idx) => {
            const topAnchor = categoryLi.querySelector(':scope > a');
            const label = topAnchor ? topAnchor.textContent.trim() : `Item ${idx + 1}`;
            const iconClass = getCategoryIcon(label);

            const railBtn = document.createElement('button');
            railBtn.type = 'button';
            railBtn.className = 'dnfl-rail-item';
            railBtn.innerHTML = `<i class="fa-solid ${iconClass}" aria-hidden="true"></i><span></span>`;
            railBtn.querySelector('span').textContent = label;

            railBtn.addEventListener('click', () => {
                rail.querySelectorAll('.dnfl-rail-item').forEach((b) => b.classList.remove('is-active'));
                railBtn.classList.add('is-active');
                renderPanel(categoryLi);
            });

            if (idx === 0) {
                railBtn.classList.add('is-active');
                renderPanel(categoryLi);
            }

            rail.appendChild(railBtn);
        });

        // Drawer Toggle Handler
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeAllPopovers(null);
            const willOpen = !drawer.classList.contains('is-open');
            drawer.classList.toggle('is-open', willOpen);
            drawer.setAttribute('aria-hidden', String(!willOpen));
            document.body.classList.toggle('dnfl-drawer-open', willOpen);
            toggleBtn.setAttribute('aria-expanded', String(willOpen));
            toggleBtn.innerHTML = willOpen
                ? '<i class="fa-solid fa-xmark" aria-hidden="true"></i>'
                : '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        });

        menuEl.appendChild(mobileBar);
        menuEl.appendChild(drawer);
    }

    // =========================================================================
    // 7. Responsive Table Wrapper Helper
    // =========================================================================
    function wrapReportTables() {
        const selector = 'table.report:not(.dnfl-table):not(#welcome):not(.toggle_login_content)';
        document.querySelectorAll(selector).forEach((table) => {
            if (table.closest('.dnfl-table-wrapper')) return;
            const wrapper = document.createElement('div');
            wrapper.className = 'dnfl-table-wrapper';
            table.parentNode.insertBefore(wrapper, table);
            wrapper.appendChild(table);
        });
    }

    // =========================================================================
    // 8. Master Shell Initialization
    // =========================================================================
    function initMflShell(menuEl) {
        if (!menuEl || menuEl.dataset.dnflShellInit === 'true') return;
        menuEl.dataset.dnflShellInit = 'true';

        const desktopList = menuEl.querySelector(':scope > ul');
        if (!desktopList) return;

        const ctx = getMflContext();
        const accountContainers = [];

        // Ensure body has dnfl scope class
        if (document.body) {
            document.body.classList.add('dnfl');
        }

        // 1. Inject Left ESPN-Style Brand Block
        if (!desktopList.querySelector('li.dnfl-nav-brand')) {
            const brandLi = document.createElement('li');
            brandLi.className = 'dnfl-nav-brand';
            const brandLink = document.createElement('a');
            brandLink.href = ctx.homeUrl;
            brandLink.textContent = NAV_CONFIG.brandLabel;
            brandLi.appendChild(brandLink);
            desktopList.insertBefore(brandLi, desktopList.firstChild);
        }

        // 2. Inject Right-Aligned Desktop Utility Icons
        if (!desktopList.querySelector('li.dnfl-nav-utilities')) {
            const utilLi = document.createElement('li');
            utilLi.className = 'dnfl-nav-utilities';

            const desktopUtils = buildUtilityControls(ctx);
            utilLi.appendChild(desktopUtils.searchBtn);
            utilLi.appendChild(desktopUtils.searchPopover);
            utilLi.appendChild(desktopUtils.accountBtn);
            utilLi.appendChild(desktopUtils.accountPopover);

            accountContainers.push({
                listEl: desktopUtils.accountList,
                headerEl: desktopUtils.accountHeader
            });

            desktopList.appendChild(utilLi);
        }

        // 3. Build Mobile Header Bar & 2-Level Split Drawer
        buildMobileShell(menuEl, desktopList, ctx, accountContainers);

        // 4. Populate Account / Welcome Links
        populateAccountMenus(accountContainers);

        // 5. Wrap Standard MFL Report Tables
        wrapReportTables();

        // 6. Global Close Handlers for Popovers
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.dnfl-nav-utilities') && !e.target.closest('.dnfl-mobile-right')) {
                closeAllPopovers(null);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAllPopovers(null);
            }
        });

        console.log(`${tag} MFL shell & navigation enhancements initialized.`);
    }

    // =========================================================================
    // 9. Bootstrap Execution
    // =========================================================================
    function start() {
        wrapReportTables();

        if (window.DNFL && window.DNFL.Utils && typeof window.DNFL.Utils.onElementReady === 'function') {
            window.DNFL.Utils.onElementReady('.myfantasyleague_menu', initMflShell);
        } else {
            const menuEl = document.querySelector('.myfantasyleague_menu');
            if (menuEl) {
                initMflShell(menuEl);
            } else {
                document.addEventListener('DOMContentLoaded', () => {
                    const el = document.querySelector('.myfantasyleague_menu');
                    if (el) initMflShell(el);
                    wrapReportTables();
                });
            }
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', wrapReportTables);
        }
    }

    start();

})(window, document);
