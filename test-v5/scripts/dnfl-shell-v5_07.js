/* ==========================================================================
   DNFL Navigation Shell & Utility Controls (dnfl-shell-v5_07.js)
   Duke Networking Fantasy League (DNFL)
   - Injects ESPN-matched left DNFL brand block & right utility icons
   - ESPN-style 2-column Account/Login dropdown (Welcome, Switch to Commissioner,
     My Franchise links, Log Out + right-hand Team Logo/Franchise/Login card)
   - Logged-out state shows only the Log In link
   - Responsive 2-level Mobile Drawer & Utility Popovers
   ========================================================================== */

(function (window, document) {
    'use strict';

    if (window.DNFLShellLoaded_v5_07) return;
    window.DNFLShellLoaded_v5_07 = true;

    window.DNFL = window.DNFL || {};

    const CATEGORY_ICONS = {
        'my franchise': 'fa-user-shield',
        'league': 'fa-trophy',
        'reports': 'fa-chart-bar',
        'communication': 'fa-comments',
        'help': 'fa-circle-question',
        'commissioner': 'fa-gavel',
        'for commissioners': 'fa-gavel',
        'account': 'fa-user-circle'
    };

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getLeagueContext() {
        const host = window.location.origin || '';
        const pathParts = (window.location.pathname || '').split('/').filter(Boolean);
        const yearMatch = pathParts.find(seg => /^20\d{2}$/.test(seg));
        const year = window.current_year || window.year || yearMatch || new Date().getFullYear().toString();

        const params = new URLSearchParams(window.location.search || '');
        let leagueId = params.get('L') || params.get('l') || window.league_id || window.mfl_league_id || (window.DNFL && window.DNFL.leagueId) || '';

        if (!leagueId) {
            const homeIdx = pathParts.indexOf('home');
            if (homeIdx !== -1 && pathParts[homeIdx + 1] && /^\d+$/.test(pathParts[homeIdx + 1])) {
                leagueId = pathParts[homeIdx + 1];
            }
        }

        if (!leagueId) {
            const menuLink = document.querySelector('.myfantasyleague_menu a[href*="L="], .myfantasyleague_menu a[href*="/home/"]');
            if (menuLink && menuLink.href) {
                const qMatch = menuLink.href.match(/[?&]L=(\d+)/i);
                const hMatch = menuLink.href.match(/\/home\/(\d+)/i);
                leagueId = (qMatch && qMatch[1]) || (hMatch && hMatch[1]) || '';
            }
        }

        return { host, year, leagueId };
    }

    function normFranchiseId(val) {
        if (val === null || val === undefined) return '';
        const s = String(val).trim();
        if (!s || s === '0000') return '';
        return s.padStart(4, '0');
    }

    function resolveSessionInfo() {
        let fid = window.franchise_id || window.mflFranchiseId || window.current_franchise_id || '';
        if (!fid && window.DNFL && window.DNFL.loggedInFranchiseId) {
            fid = window.DNFL.loggedInFranchiseId;
        }
        if (!fid && document.cookie) {
            const cookieMatch = document.cookie.match(/(?:MFL_USER_ID|MFL_FRANCHISE_ID|franchise_id)=([^;]+)/i);
            if (cookieMatch && cookieMatch[1]) {
                const rawVal = decodeURIComponent(cookieMatch[1]);
                const idMatch = rawVal.match(/(?:u%3D|u=)?(\d{4})/i);
                if (idMatch && idMatch[1]) fid = idMatch[1];
            }
        }

        const normFid = normFranchiseId(fid);
        const isCommish = String(fid).trim() === '0000';
        const welcomeEl = document.querySelector('#welcome, .pageheader .welcome, .welcome') || (window.DNFL && window.DNFL._fetchedWelcomeEl) || null;
        const welcomeAnchors = Array.from(document.querySelectorAll('#welcome a, .pageheader .welcome a, .welcome a'));
        if (window.DNFL && window.DNFL._fetchedWelcomeEl) {
            welcomeAnchors.push(...Array.from(window.DNFL._fetchedWelcomeEl.querySelectorAll('a')));
        }
        const welcomeText = welcomeEl ? (welcomeEl.textContent || '').replace(/\s+/g, ' ').trim() : '';

        // Check if user is logged in (franchise_id set, or welcome has a Logout link)
        const logoutAnchor = welcomeAnchors.find(a => /logout|log\s*out/i.test(a.textContent || '') || /logout/i.test(a.href || '')) || null;
        const loginAnchor = welcomeAnchors.find(a => /login|log\s*in/i.test(a.textContent || '') || /\/login/i.test(a.href || '')) || null;

        const isLoggedIn = Boolean(normFid || isCommish || logoutAnchor);

        // Extract Become Commissioner / Become Owner link if present
        const extraRoleAnchors = Array.from(document.querySelectorAll('.myfantasyleague_menu a[href*="BECOME"], .mm-myacct a[href*="BECOME"]'));
        const allRoleAnchors = [...welcomeAnchors, ...extraRoleAnchors];

        let roleSwitchLink = null;
        if (isCommish) {
            const ownerAnchor = allRoleAnchors.find(a =>
                /become\s*owner|switch\s*to\s*owner/i.test(a.textContent || '') ||
                (/BECOME/i.test(a.href || '') && !/FRANCHISE=0000|become_commish/i.test(a.href || ''))
            ) || null;
            if (ownerAnchor) {
                roleSwitchLink = { text: 'Become Owner', href: ownerAnchor.href };
            }
        } else {
            const commishAnchor = allRoleAnchors.find(a =>
                /become\s*commish|become\s*commissioner|switch\s*to\s*commissioner|commissioner|commish/i.test(a.textContent || '') ||
                /FRANCHISE=0000|become_commish|BECOME/i.test(a.href || '')
            ) || null;
            if (commishAnchor) {
                roleSwitchLink = { text: commishAnchor.textContent.trim() || 'Become Commissioner', href: commishAnchor.href };
            }
        }

        // Extract Franchise Metadata from franchiseDatabase or DNFL.franchiseMap (prefer logo over icon)
        let franchiseName = '';
        let ownerName = '';
        let teamLogo = '';

        if (normFid) {
            const dbEntry = (window.franchiseDatabase && (window.franchiseDatabase['fid_' + normFid] || window.franchiseDatabase[normFid])) || null;
            const mapEntry = (window.DNFL && window.DNFL.franchiseMap && window.DNFL.franchiseMap[normFid]) || null;

            franchiseName = (dbEntry && dbEntry.name) || (mapEntry && mapEntry.name) || '';
            ownerName = (dbEntry && (dbEntry.owner_name || dbEntry.ownerName)) || (mapEntry && (mapEntry.owner_name || mapEntry.ownerName)) || '';
            teamLogo = (dbEntry && (dbEntry.logo || dbEntry.icon)) || (mapEntry && (mapEntry.logo || mapEntry.icon)) || '';
        }

        // Parse Owner / Login Name from #welcome text (e.g., "Welcome, Jason Rosario! (...)")
        let welcomeName = '';
        if (welcomeText) {
            const match = welcomeText.match(/Welcome[,:\s]+([^!(|\n]+)/i);
            if (match && match[1]) {
                welcomeName = match[1].trim();
            }
        }

        if (!ownerName) {
            ownerName = welcomeName || (isCommish ? 'Commissioner' : franchiseName) || 'Owner';
        }
        if (!franchiseName) {
            franchiseName = isCommish ? 'League Commissioner' : 'My Franchise';
        }

        const loginName = welcomeName || ownerName || '';

        const { host, year, leagueId } = getLeagueContext();
        const baseLeagueUrl = leagueId ? `${host}/${year}` : `${host}/${year}`;
        const loginHref = (loginAnchor && loginAnchor.href)
            ? loginAnchor.href
            : `${baseLeagueUrl}/login${leagueId ? '?L=' + encodeURIComponent(leagueId) : ''}`;
        const logoutHref = (logoutAnchor && logoutAnchor.href)
            ? logoutAnchor.href
            : `${baseLeagueUrl}/logout${leagueId ? '?L=' + encodeURIComponent(leagueId) : ''}`;

        return {
            isLoggedIn,
            isCommish,
            franchiseId: normFid,
            franchiseName,
            ownerName,
            loginName,
            teamLogo,
            commishLink: roleSwitchLink,
            loginHref,
            logoutHref
        };
    }

    function extractMyFranchiseLinks(menuEl) {
        const links = [];
        const topItems = Array.from(menuEl.querySelectorAll(':scope > ul > li'));
        const myFranchiseLi = topItems.find(li => {
            const a = li.querySelector(':scope > a');
            return a && /my\s*franchise/i.test((a.textContent || '').trim());
        });

        if (!myFranchiseLi) return links;

        const subAnchors = myFranchiseLi.querySelectorAll('ul li a');
        subAnchors.forEach(a => {
            const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
            const href = a.getAttribute('href') || a.href;
            if (text && href && !/^#?$/.test(href)) {
                links.push({ text, href: a.href || href });
            }
        });

        return links;
    }

    function buildAccountPopoverContent(menuEl) {
        const session = resolveSessionInfo();

        if (!session.isLoggedIn) {
            return {
                isLoggedIn: false,
                html: `
                    <ul class="dnfl-account-links">
                        <li>
                            <a href="${escapeHtml(session.loginHref)}">
                                <i class="fa-solid fa-right-to-bracket"></i> Log In
                            </a>
                        </li>
                    </ul>
                `
            };
        }

        const myFranchiseLinks = extractMyFranchiseLinks(menuEl);
        const hasMiddleLinks = myFranchiseLinks.length > 0;

        let switchHtml = '';
        if (session.commishLink) {
            switchHtml = `
                <ul class="dnfl-account-links">
                    <li class="dnfl-account-commish">
                        <a href="${escapeHtml(session.commishLink.href)}">
                            <i class="fa-solid fa-right-left"></i> ${escapeHtml(session.commishLink.text)}
                        </a>
                    </li>
                </ul>
            `;
        }

        let linksHtml = '';
        myFranchiseLinks.forEach(item => {
            linksHtml += `
                <li>
                    <a href="${escapeHtml(item.href)}">${escapeHtml(item.text)}</a>
                </li>
            `;
        });

        linksHtml += `
            <li class="dnfl-account-divider">
                <a href="${escapeHtml(session.logoutHref)}">
                    <i class="fa-solid fa-right-from-bracket"></i> Log Out
                </a>
            </li>
        `;

        const logoColHtml = session.teamLogo
            ? `<div class="dnfl-account-col-team">
                    <div class="dnfl-account-team-card">
                        <img src="${escapeHtml(session.teamLogo)}" alt="${escapeHtml(session.franchiseName)}" class="dnfl-account-team-logo" onerror="this.closest('.dnfl-account-col-team').style.display='none';" />
                    </div>
                </div>`
            : '';

        const html = `
            <div class="dnfl-account-grid">
                <div class="dnfl-account-col-links">
                    <div class="dnfl-account-top-group ${hasMiddleLinks ? '' : 'no-divider'}">
                        <div class="dnfl-account-header">Welcome ${escapeHtml(session.ownerName)}!</div>
                        ${switchHtml}
                    </div>
                    <ul class="dnfl-account-links">
                        ${linksHtml}
                    </ul>
                </div>
                ${logoColHtml}
            </div>
        `;

        return { isLoggedIn: true, html };
    }

    function buildNotificationsContent() {
        const sections = [];
        const remindersEl = document.getElementById('league_reminders');
        if (remindersEl) {
            const links = Array.from(remindersEl.querySelectorAll('a')).filter(a => (a.textContent || '').trim());
            if (links.length) {
                sections.push({
                    title: 'League Reminders',
                    items: links.map(a => ({ text: a.textContent.trim(), href: a.href }))
                });
            }
        }

        const notices = Array.from(document.querySelectorAll('#body_home .homepagemessage:not(#league_reminders)'));
        notices.forEach(box => {
            const titleEl = box.querySelector('caption, h3, th');
            const title = titleEl ? titleEl.textContent.trim() : 'League Notice';
            const text = (box.textContent || '').replace(/\s+/g, ' ').trim();
            if (text) {
                sections.push({
                    title,
                    items: [{ text: text.slice(0, 140) + (text.length > 140 ? '…' : ''), href: '#' }]
                });
            }
        });

        if (!sections.length) {
            return {
                count: 0,
                html: `
                    <div class="dnfl-notif-empty">
                        <i class="fa-regular fa-bell-slash"></i>
                        <span>No active league reminders or notices.</span>
                    </div>
                `
            };
        }

        let count = 0;
        let html = '<div class="dnfl-notif-body">';
        sections.forEach(sec => {
            html += `<div class="dnfl-notif-section-header"><div class="dnfl-notif-section-title">${escapeHtml(sec.title)}</div></div>`;
            html += '<ul class="dnfl-notif-list">';
            sec.items.forEach(item => {
                count++;
                html += `
                    <li>
                        <a class="dnfl-notif-item" href="${escapeHtml(item.href)}">
                            <i class="fa-solid fa-circle-info"></i>
                            <span>${escapeHtml(item.text)}</span>
                        </a>
                    </li>
                `;
            });
            html += '</ul>';
        });
        html += '</div>';

        return { count, html };
    }

    function closeAllPopovers(exceptEl) {
        document.querySelectorAll('.dnfl-util-popover.is-open').forEach(pop => {
            if (pop !== exceptEl) pop.classList.remove('is-open');
        });
        document.querySelectorAll('.dnfl-util-btn.is-active').forEach(btn => {
            if (!exceptEl || btn.nextElementSibling !== exceptEl) btn.classList.remove('is-active');
        });
    }

    function initDesktopShell(menuEl) {
        const mainUl = menuEl.querySelector(':scope > ul');
        if (!mainUl) return;

        // 1. Inject Left Brand Block ("DNFL")
        if (!mainUl.querySelector('li.dnfl-nav-brand')) {
            const { host, year, leagueId } = getLeagueContext();
            const homeHref = leagueId ? `${host}/${year}/home/${encodeURIComponent(leagueId)}` : `${host}/${year}`;
            const brandLi = document.createElement('li');
            brandLi.className = 'dnfl-nav-brand';
            brandLi.innerHTML = `<a href="${escapeHtml(homeHref)}" title="DNFL Home">DNFL</a>`;
            mainUl.insertBefore(brandLi, mainUl.firstChild);
        }

        // 2. Inject Right Utility Controls (Search, Notifications, Account)
        if (!mainUl.querySelector('li.dnfl-nav-utilities')) {
            const utilLi = document.createElement('li');
            utilLi.className = 'dnfl-nav-utilities';

            // Search Popover (ensure league ID hidden input is always included)
            const { host, year, leagueId } = getLeagueContext();
            const existingSearchForm = menuEl.querySelector('li.player-search form');
            let searchFormHtml = '';
            if (existingSearchForm) {
                const clonedForm = existingSearchForm.cloneNode(true);
                let lInput = clonedForm.querySelector('input[name="L"]');
                if (leagueId && (!lInput || !lInput.value)) {
                    if (!lInput) {
                        lInput = document.createElement('input');
                        lInput.type = 'hidden';
                        lInput.name = 'L';
                        clonedForm.insertBefore(lInput, clonedForm.firstChild);
                    }
                    lInput.value = leagueId;
                }
                searchFormHtml = clonedForm.outerHTML;
            } else {
                searchFormHtml = `
                    <form class="dnfl-search-form" action="${escapeHtml(host + '/' + year + '/player_search')}" method="get">
                        ${leagueId ? `<input type="hidden" name="L" value="${escapeHtml(leagueId)}" />` : ''}
                        <input type="text" name="NAME" placeholder="Search players..." aria-label="Search players" />
                        <button type="submit">Go</button>
                    </form>
                `;
            }

            const notifData = buildNotificationsContent();
            const accountData = buildAccountPopoverContent(menuEl);

            utilLi.innerHTML = `
                <button type="button" class="dnfl-util-btn" data-dnfl-pop="search" aria-label="Player Search" title="Player Search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                </button>
                <div class="dnfl-util-popover dnfl-search-popover" data-dnfl-pop-panel="search">
                    <div class="dnfl-search-form">${searchFormHtml}</div>
                </div>

                <button type="button" class="dnfl-util-btn" data-dnfl-pop="notif" aria-label="Notifications" title="Notifications">
                    <i class="fa-regular fa-bell"></i>
                    ${notifData.count > 0 ? `<span class="dnfl-notif-badge">${notifData.count}</span>` : ''}
                </button>
                <div class="dnfl-util-popover dnfl-notif-popover" data-dnfl-pop-panel="notif">
                    ${notifData.html}
                </div>

                <button type="button" class="dnfl-util-btn" data-dnfl-pop="account" aria-label="Account" title="Account">
                    <i class="fa-regular fa-circle-user"></i>
                </button>
                <div class="dnfl-util-popover dnfl-account-popover ${accountData.isLoggedIn ? '' : 'is-logged-out'}" data-dnfl-pop-panel="account">
                    ${accountData.html}
                </div>
            `;

            mainUl.appendChild(utilLi);

            // Toggle popover clicks
            utilLi.querySelectorAll('.dnfl-util-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const key = btn.getAttribute('data-dnfl-pop');
                    const panel = utilLi.querySelector(`[data-dnfl-pop-panel="${key}"]`);
                    if (!panel) return;
                    const willOpen = !panel.classList.contains('is-open');
                    closeAllPopovers(panel);
                    panel.classList.toggle('is-open', willOpen);
                    btn.classList.toggle('is-active', willOpen);

                    if (willOpen && key === 'search') {
                        const input = panel.querySelector('input[type="text"]');
                        if (input) setTimeout(() => input.focus(), 30);
                    }
                });
            });

            // Prevent clicks inside popover from closing it
            utilLi.querySelectorAll('.dnfl-util-popover').forEach(pop => {
                pop.addEventListener('click', (e) => e.stopPropagation());
            });
        }
    }

    function initMobileShell(menuEl) {
        if (menuEl.querySelector('.dnfl-mobile-bar')) return;

        const { host, year, leagueId } = getLeagueContext();
        const homeHref = leagueId ? `${host}/${year}/home/${encodeURIComponent(leagueId)}` : `${host}/${year}`;

        const mobileBar = document.createElement('div');
        mobileBar.className = 'dnfl-mobile-bar';
        mobileBar.innerHTML = `
            <div class="dnfl-mobile-left">
                <button type="button" class="dnfl-mobile-toggle" aria-label="Open Menu">
                    <i class="fa-solid fa-bars"></i>
                </button>
                <a class="dnfl-mobile-brand" href="${escapeHtml(homeHref)}">DNFL</a>
            </div>
            <div class="dnfl-mobile-right"></div>
        `;

        const drawer = document.createElement('div');
        drawer.className = 'dnfl-mobile-drawer';
        drawer.innerHTML = `
            <div class="dnfl-mobile-rail"></div>
            <div class="dnfl-mobile-panel">
                <div class="dnfl-mobile-panel-title">Menu</div>
                <ul class="dnfl-mobile-panel-list"></ul>
            </div>
        `;

        menuEl.appendChild(mobileBar);
        menuEl.appendChild(drawer);

        const railEl = drawer.querySelector('.dnfl-mobile-rail');
        const panelTitleEl = drawer.querySelector('.dnfl-mobile-panel-title');
        const panelListEl = drawer.querySelector('.dnfl-mobile-panel-list');

        const categories = Array.from(menuEl.querySelectorAll(':scope > ul > li:not(.dnfl-nav-brand):not(.dnfl-nav-utilities):not(.mfl-icon):not(.player-search)'))
            .map(li => {
                const topA = li.querySelector(':scope > a');
                if (!topA) return null;
                const title = (topA.textContent || '').trim();
                const subLinks = Array.from(li.querySelectorAll(':scope > ul > li')).map(subLi => {
                    const subA = subLi.querySelector(':scope > a');
                    const nested = Array.from(subLi.querySelectorAll(':scope > ul > li > a')).map(na => ({
                        text: (na.textContent || '').trim(),
                        href: na.href
                    }));
                    return {
                        text: subA ? (subA.textContent || '').trim() : '',
                        href: subA ? subA.href : '#',
                        nested
                    };
                });
                return { title, href: topA.href, subLinks };
            })
            .filter(Boolean);

        // Append Account category in mobile rail
        const accountData = buildAccountPopoverContent(menuEl);
        categories.push({
            title: 'Account',
            isAccount: true,
            accountHtml: accountData.html
        });

        function renderCategory(catIndex) {
            const cat = categories[catIndex];
            if (!cat) return;

            railEl.querySelectorAll('.dnfl-rail-item').forEach((btn, idx) => {
                btn.classList.toggle('is-active', idx === catIndex);
            });

            panelTitleEl.textContent = cat.title;
            if (cat.isAccount) {
                panelListEl.innerHTML = cat.accountHtml;
                return;
            }

            let html = '';
            if (cat.subLinks.length === 0 && cat.href) {
                html += `<li><a href="${escapeHtml(cat.href)}">${escapeHtml(cat.title)}</a></li>`;
            } else {
                cat.subLinks.forEach(item => {
                    if (item.nested && item.nested.length > 0) {
                        html += `<li class="dnfl-mobile-sublabel">${escapeHtml(item.text)}</li>`;
                        item.nested.forEach(n => {
                            html += `<li class="dnfl-mobile-nested"><a href="${escapeHtml(n.href)}">${escapeHtml(n.text)}</a></li>`;
                        });
                    } else if (item.text) {
                        html += `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.text)}</a></li>`;
                    }
                });
            }
            panelListEl.innerHTML = html;
        }

        categories.forEach((cat, idx) => {
            const key = cat.title.toLowerCase();
            const iconClass = CATEGORY_ICONS[key] || 'fa-folder';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dnfl-rail-item';
            btn.innerHTML = `<i class="fa-solid ${iconClass}"></i><span>${escapeHtml(cat.title)}</span>`;
            btn.addEventListener('click', () => renderCategory(idx));
            railEl.appendChild(btn);
        });

        const toggleBtn = mobileBar.querySelector('.dnfl-mobile-toggle');
        toggleBtn.addEventListener('click', () => {
            const isOpen = drawer.classList.toggle('is-open');
            document.body.classList.toggle('dnfl-drawer-open', isOpen);
            if (isOpen && categories.length > 0) {
                renderCategory(0);
            }
        });
    }

    function hydrateWelcomeModule(menuEl) {
        if (window.DNFL._welcomeFetched) return;
        const session = resolveSessionInfo();
        if (session.commishLink) return;

        const { host, year, leagueId } = getLeagueContext();
        if (!leagueId || typeof window.fetch !== 'function') return;

        window.DNFL._welcomeFetched = true;
        fetch(`${host}/${year}/home/${encodeURIComponent(leagueId)}?MODULE=WELCOME`, { credentials: 'same-origin' })
            .then(resp => resp.ok ? resp.text() : '')
            .then(htmlText => {
                if (!htmlText) return;
                const doc = new DOMParser().parseFromString(htmlText, 'text/html');
                const fetchedWelcome = doc.querySelector('#welcome, .welcome');
                if (!fetchedWelcome) return;

                window.DNFL._fetchedWelcomeEl = fetchedWelcome;
                const accountData = buildAccountPopoverContent(menuEl);
                const pop = menuEl.querySelector('[data-dnfl-pop-panel="account"]');
                if (pop) {
                    pop.innerHTML = accountData.html;
                    pop.classList.toggle('is-logged-out', !accountData.isLoggedIn);
                }
            })
            .catch(() => {});
    }

    function init() {
        const menuEl = document.querySelector('.myfantasyleague_menu');
        if (!menuEl) return;

        initDesktopShell(menuEl);
        initMobileShell(menuEl);
        hydrateWelcomeModule(menuEl);

        if (!document.body.dataset.dnflShellBound) {
            document.addEventListener('click', () => closeAllPopovers(null));
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeAllPopovers(null);
            });
            document.body.dataset.dnflShellBound = 'true';
        }
    }

    window.DNFL.Shell = { init, resolveSessionInfo };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    window.addEventListener('dnfl:ready', init);

})(window, document);
