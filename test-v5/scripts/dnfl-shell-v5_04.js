/* ==========================================================================
   DNFL Master MFL Shell & Navigation Enhancements (dnfl-shell-v5_04.js)
   Duke Networking Fantasy League (DNFL)
   ========================================================================== */

(function (window, document) {
    'use strict';

    const SHELL_VERSION = '5.0.4';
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
        const sameOriginBaseUrl = window.location.origin.replace(/\/$/, '');
        const baseUrl = (typeof window.baseURLDynamic === 'string' && window.baseURLDynamic)
            ? window.baseURLDynamic.replace(/\/$/, '')
            : sameOriginBaseUrl;

        const yearMatch = window.location.pathname.match(/\/(\d{4})\//);
        const year = (typeof window.year !== 'undefined' && window.year)
            ? String(window.year)
            : (yearMatch ? yearMatch[1] : String(new Date().getFullYear()));

        const leagueParamMatch = window.location.search.match(/[?&]L=(\d+)/i)
            || window.location.pathname.match(/\/home\/(\d+)/i);
        const leagueId = (typeof window.league_id !== 'undefined' && window.league_id)
            ? String(window.league_id)
            : (leagueParamMatch ? leagueParamMatch[1] : '');

        const franchiseId = (typeof window.franchise_id !== 'undefined' && window.franchise_id)
            ? String(window.franchise_id)
            : '';

        const homeUrl = leagueId
            ? `${baseUrl}/${year}/home/${leagueId}`
            : `${baseUrl}/`;

        const sameOriginHomeUrl = leagueId
            ? `${sameOriginBaseUrl}/${year}/home/${leagueId}`
            : `${sameOriginBaseUrl}/`;

        return {
            baseUrl,
            sameOriginBaseUrl,
            year,
            leagueId,
            franchiseId,
            homeUrl,
            sameOriginHomeUrl
        };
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

    function revealHomeSection(hash) {
        if (!document.body || !hash) return false;
        let targetEl = null;

        if (hash === '#league_reminders') {
            targetEl = document.querySelector('#league_reminders');
            if (targetEl) {
                document.body.classList.add('dnfl-reveal-reminders');
            }
        } else if (hash === '#dnfl_notices') {
            targetEl = document.querySelector('#body_home .homepagemessage:not(#league_reminders)');
            if (targetEl) {
                document.body.classList.add('dnfl-reveal-notices');
            }
        }

        if (targetEl) {
            setTimeout(() => {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 40);
            return true;
        }
        return false;
    }

    // =========================================================================
    // 4. User Welcome / Account Links Loader (Merged DOM + ?MODULE=WELCOME)
    // =========================================================================
    function extractLinksFromSelector(rootDoc, selector) {
        if (!rootDoc) return [];
        return Array.from(rootDoc.querySelectorAll(selector))
            .map((a) => ({
                href: (a.getAttribute('href') || '').trim(),
                label: (a.textContent || '').replace(/\s+/g, ' ').trim(),
                target: (a.getAttribute('target') || '').trim()
            }))
            .filter((l) => l.label && l.href && !l.href.startsWith('javascript:'));
    }

    function normalizeHrefForDedupe(href) {
        try {
            const u = new URL(href, window.location.origin);
            return `${u.pathname}${u.search}`.toLowerCase();
        } catch (e) {
            return (href || '').toLowerCase();
        }
    }

    function mergeAndDedupeLinks(...linkLists) {
        const seen = new Set();
        const merged = [];

        linkLists.forEach((list) => {
            if (!Array.isArray(list)) return;
            list.forEach((item) => {
                if (!item || !item.label || !item.href) return;
                const key = `${normalizeHrefForDedupe(item.href)}|${item.label.toLowerCase()}`;
                if (seen.has(key)) return;
                seen.add(key);
                merged.push(item);
            });
        });

        return merged;
    }

    function renderAccountLinks(listEl, headerEl, links, greetingText, ctx) {
        if (!listEl) return;
        if (headerEl && greetingText) {
            headerEl.textContent = greetingText;
        }
        listEl.innerHTML = '';

        if (!links || links.length === 0) {
            const li = document.createElement('li');
            const a = document.createElement('a');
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

            const isLogout = /logout/i.test(item.href) || /log\s*out/i.test(item.label);
            const iconClass = item.icon || (isLogout ? 'fa-right-from-bracket' : 'fa-angle-right');

            a.innerHTML = `<i class="fa-solid ${iconClass}" aria-hidden="true"></i><span></span>`;
            a.querySelector('span').textContent = item.label;
            li.appendChild(a);
            listEl.appendChild(li);
        });
    }

    async function populateAccountMenus(accountContainers, ctx) {
        if (!accountContainers || accountContainers.length === 0) return;

        // 1. Gather greeting & links from .pageheader .welcome (always present in MFL DOM)
        const domPageHeaderWelcome = document.querySelector('.pageheader .welcome');
        const pageHeaderLinks = extractLinksFromSelector(domPageHeaderWelcome, 'a[href]');

        let greeting = 'Account & Settings';
        if (domPageHeaderWelcome) {
            const boldEl = domPageHeaderWelcome.querySelector('b, strong, a');
            if (boldEl && boldEl.textContent.trim()) {
                greeting = boldEl.textContent.replace(/\s+/g, ' ').trim();
            }
        }

        // 2. Gather links from #welcome if already present in DOM
        const domWelcomeLinks = extractLinksFromSelector(document, '#welcome a[href]');
        const domWelcomeBold = document.querySelector('#welcome td b, #welcome td strong');
        if (domWelcomeBold && domWelcomeBold.textContent.trim()) {
            greeting = domWelcomeBold.textContent.replace(/\s+/g, ' ').trim();
        }

        // 3. Fetch ?MODULE=WELCOME via same-origin URL if #welcome isn't in DOM
        let fetchedWelcomeLinks = [];
        if (domWelcomeLinks.length === 0 && ctx.leagueId) {
            try {
                const resp = await fetch(`${ctx.sameOriginHomeUrl}?MODULE=WELCOME`, {
                    credentials: 'same-origin'
                });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const html = await resp.text();
                const doc = new DOMParser().parseFromString(html, 'text/html');
                fetchedWelcomeLinks = extractLinksFromSelector(doc, '#welcome a[href]');

                const fetchedBold = doc.querySelector('#welcome td b, #welcome td strong');
                if (fetchedBold && fetchedBold.textContent.trim()) {
                    greeting = fetchedBold.textContent.replace(/\s+/g, ' ').trim();
                }
            } catch (err) {
                console.warn(`${tag} Could not load ?MODULE=WELCOME links:`, err);
            }
        }

        // 4. Merge & dedupe all discovered links
        const mergedLinks = mergeAndDedupeLinks(fetchedWelcomeLinks, domWelcomeLinks, pageHeaderLinks);

        // 5. Ensure Logout link exists if user appears logged in
        const isLoggedIn = Boolean(ctx.franchiseId)
            || (domPageHeaderWelcome && !/^\s*login\s*$/i.test(greeting) && mergedLinks.some((l) => !/\/login/i.test(l.href)));

        const hasLogout = mergedLinks.some(
            (l) => /\/logout/i.test(l.href) || /log\s*out/i.test(l.label)
        );

        if (isLoggedIn && !hasLogout && ctx.leagueId) {
            mergedLinks.push({
                href: `${ctx.baseUrl}/${ctx.year}/logout?L=${ctx.leagueId}`,
                label: 'Logout',
                target: '',
                icon: 'fa-right-from-bracket'
            });
        }

        accountContainers.forEach(({ listEl, headerEl }) => {
            renderAccountLinks(listEl, headerEl, mergedLinks, greeting, ctx);
        });
    }

    // =========================================================================
    // 5. Notifications, League Reminders & Homepage Messages Loader
    // =========================================================================
    function sanitizeRichFragment(rootEl) {
        const clone = rootEl.cloneNode(true);
        clone.querySelectorAll('script, iframe, object, embed, style, link').forEach((el) => el.remove());
        clone.querySelectorAll('*').forEach((el) => {
            Array.from(el.attributes).forEach((attr) => {
                if (attr.name.toLowerCase().startsWith('on')) {
                    el.removeAttribute(attr.name);
                }
                if ((attr.name === 'href' || attr.name === 'src') && /^\s*javascript:/i.test(attr.value)) {
                    el.removeAttribute(attr.name);
                }
            });
        });
        return clone;
    }

    function extractRichNotificationCards(containerEl, type) {
        const items = [];
        if (!containerEl) return items;

        // Grab section caption/header if available
        const captionEl = containerEl.querySelector('caption, th');
        const containerTitle = captionEl ? captionEl.textContent.replace(/\s+/g, ' ').trim() : '';

        const rows = Array.from(containerEl.querySelectorAll(':scope > tbody > tr, :scope > tr'));
        const contentRows = rows.length > 0
            ? rows.filter((row) => row.querySelectorAll('td').length > 0)
            : [containerEl];

        contentRows.forEach((row) => {
            const cells = row.tagName === 'TR'
                ? Array.from(row.querySelectorAll(':scope > td'))
                : [row];

            if (cells.length === 0) return;

            const htmlParts = [];
            const textParts = [];
            let firstHref = '';
            let firstTarget = '';

            cells.forEach((cell) => {
                const sanitized = sanitizeRichFragment(cell);
                const cellText = (sanitized.textContent || '').replace(/\s+/g, ' ').trim();
                const cellHtml = sanitized.innerHTML.trim();
                if (!cellText && !sanitized.querySelector('img, a, table')) return;

                if (!firstHref) {
                    const firstLink = sanitized.querySelector('a[href]');
                    if (firstLink) {
                        firstHref = firstLink.getAttribute('href') || '';
                        firstTarget = firstLink.getAttribute('target') || '';
                    }
                }

                if (cellText) textParts.push(cellText);
                if (cellHtml) htmlParts.push(`<div class="dnfl-notif-cell">${cellHtml}</div>`);
            });

            const fullText = textParts.join(' — ').trim();
            const fullHtml = htmlParts.join('');
            if (!fullText && !fullHtml) return;

            const tempWrap = document.createElement('div');
            tempWrap.innerHTML = fullHtml;
            const linkCount = tempWrap.querySelectorAll('a[href]').length;
            const hasRichStructure = Boolean(
                tempWrap.querySelector('br, p, ul, ol, table, div > div') || linkCount > 1 || fullText.length > 105
            );

            const summary = fullText.length > 105
                ? `${fullText.slice(0, 102).trim()}...`
                : (fullText || containerTitle || (type === 'reminder' ? 'League Reminder' : 'League Notice'));

            items.push({
                type,
                title: containerTitle,
                summary,
                fullHtml,
                hasRichStructure,
                href: firstHref,
                target: firstTarget
            });
        });

        return items;
    }

    function renderNotifications(notifContainers, payload, ctx) {
        const totalCount =
            payload.alerts.length +
            payload.reminders.length +
            payload.messages.length;

        notifContainers.forEach(({ btnEl, badgeEl, bodyEl }) => {
            if (badgeEl) {
                if (totalCount > 0) {
                    badgeEl.textContent = totalCount > 99 ? '99+' : String(totalCount);
                    badgeEl.style.display = 'inline-flex';
                } else {
                    badgeEl.textContent = '';
                    badgeEl.style.display = 'none';
                }
            }

            if (btnEl) {
                btnEl.classList.toggle('has-notifications', totalCount > 0);
            }

            if (!bodyEl) return;
            bodyEl.innerHTML = '';

            if (totalCount === 0) {
                const empty = document.createElement('div');
                empty.className = 'dnfl-notif-empty';
                empty.textContent = 'No active notifications';

                if (ctx.leagueId && ctx.franchiseId) {
                    const customLink = document.createElement('a');
                    customLink.className = 'dnfl-notif-footer-link';
                    customLink.href = `${ctx.baseUrl}/${ctx.year}/csetup?L=${ctx.leagueId}&C=FCUSTOM&F=${ctx.franchiseId}`;
                    customLink.textContent = 'Configure League Reminders';
                    empty.appendChild(customLink);
                }

                bodyEl.appendChild(empty);
                return;
            }

            // Alerts Section (Simple actionable items)
            if (payload.alerts.length > 0) {
                const secTitle = document.createElement('div');
                secTitle.className = 'dnfl-notif-section-title';
                secTitle.textContent = 'Alerts';
                bodyEl.appendChild(secTitle);

                const ul = document.createElement('ul');
                ul.className = 'dnfl-notif-list';

                payload.alerts.forEach((item) => {
                    const li = document.createElement('li');
                    const el = item.href ? document.createElement('a') : document.createElement('div');
                    el.className = 'dnfl-notif-item';
                    if (item.href) {
                        el.href = item.href;
                        if (item.target) el.target = item.target;
                    }
                    el.innerHTML = '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><span></span>';
                    el.querySelector('span').textContent = item.text;
                    li.appendChild(el);
                    ul.appendChild(li);
                });

                bodyEl.appendChild(ul);
            }

            // Rich Expandable Sections (League Reminders & League Notices)
            function appendRichSection(title, items, iconClass, fallbackHref, fallbackLabel, revealHash) {
                if (!items || items.length === 0) return;

                const secHeader = document.createElement('div');
                secHeader.className = 'dnfl-notif-section-header';

                const secTitle = document.createElement('div');
                secTitle.className = 'dnfl-notif-section-title';
                secTitle.textContent = title;
                secHeader.appendChild(secTitle);

                if (fallbackHref) {
                    const viewAll = document.createElement('a');
                    viewAll.className = 'dnfl-notif-section-link';
                    viewAll.href = fallbackHref;
                    viewAll.textContent = fallbackLabel || 'View';
                    viewAll.addEventListener('click', (e) => {
                        if (revealHash && revealHomeSection(revealHash)) {
                            e.preventDefault();
                            closeAllPopovers(null);
                            if (window.history && typeof window.history.replaceState === 'function') {
                                window.history.replaceState(null, '', revealHash);
                            }
                        }
                    });
                    secHeader.appendChild(viewAll);
                }

                bodyEl.appendChild(secHeader);

                const ul = document.createElement('ul');
                ul.className = 'dnfl-notif-list dnfl-notif-rich-list';

                items.forEach((item) => {
                    const li = document.createElement('li');
                    li.className = 'dnfl-notif-card';

                    const cardHeader = document.createElement('div');
                    cardHeader.className = 'dnfl-notif-card-header';

                    const icon = document.createElement('i');
                    icon.className = `fa-solid ${iconClass}`;
                    icon.setAttribute('aria-hidden', 'true');
                    cardHeader.appendChild(icon);

                    if (!item.hasRichStructure && item.href) {
                        const directLink = document.createElement('a');
                        directLink.className = 'dnfl-notif-card-summary';
                        directLink.href = item.href;
                        if (item.target) directLink.target = item.target;
                        directLink.textContent = item.summary;
                        cardHeader.appendChild(directLink);
                    } else {
                        const summarySpan = document.createElement('span');
                        summarySpan.className = 'dnfl-notif-card-summary';
                        summarySpan.textContent = item.summary;
                        cardHeader.appendChild(summarySpan);
                    }

                    li.appendChild(cardHeader);

                    if (item.hasRichStructure && item.fullHtml) {
                        const actionsRow = document.createElement('div');
                        actionsRow.className = 'dnfl-notif-card-actions';

                        const toggleBtn = document.createElement('button');
                        toggleBtn.type = 'button';
                        toggleBtn.className = 'dnfl-notif-toggle';
                        toggleBtn.setAttribute('aria-expanded', 'false');
                        toggleBtn.textContent = 'Details';

                        const detailsBox = document.createElement('div');
                        detailsBox.className = 'dnfl-notif-card-details';
                        detailsBox.innerHTML = item.fullHtml;

                        toggleBtn.addEventListener('click', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const expanded = detailsBox.classList.toggle('is-expanded');
                            toggleBtn.setAttribute('aria-expanded', String(expanded));
                            toggleBtn.textContent = expanded ? 'Hide' : 'Details';
                        });

                        actionsRow.appendChild(toggleBtn);

                        if (item.href) {
                            const openLink = document.createElement('a');
                            openLink.className = 'dnfl-notif-open-link';
                            openLink.href = item.href;
                            if (item.target) openLink.target = item.target;
                            openLink.textContent = 'Open Link';
                            actionsRow.appendChild(openLink);
                        }

                        li.appendChild(actionsRow);
                        li.appendChild(detailsBox);
                    }

                    ul.appendChild(li);
                });

                bodyEl.appendChild(ul);
            }

            const homeRemindersHref = ctx.leagueId ? `${ctx.sameOriginHomeUrl}#league_reminders` : '';
            const homeNoticesHref = ctx.leagueId ? `${ctx.sameOriginHomeUrl}#dnfl_notices` : '';
            appendRichSection('League Reminders', payload.reminders, 'fa-calendar-check', homeRemindersHref, 'On Home', '#league_reminders');
            appendRichSection('League Notices', payload.messages, 'fa-bullhorn', homeNoticesHref, 'On Home', '#dnfl_notices');
        });
    }

    async function fetchTradeAlertsFallback(ctx, existingAlerts) {
        if (!ctx.leagueId || !ctx.franchiseId) return [];
        const hasTradeAlert = existingAlerts.some((a) => /trade/i.test(a.text));
        if (hasTradeAlert) return [];

        try {
            const resp = await fetch(`${ctx.sameOriginHomeUrl}?MODULE=TRADES`, {
                credentials: 'same-origin'
            });
            if (!resp.ok) return [];
            const html = await resp.text();
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const tradeAlerts = [];
            const checks = [
                { match: 'proposed by me', label: 'Trade(s) Proposed by You', href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=05` },
                { match: 'proposed by others', label: 'Trade Offer(s) Proposed by Others', href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=05` },
                { match: 'awaiting your review', label: 'Trade(s) Awaiting Your Review', href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=05` },
                { match: 'pending commissioner review', label: 'Trade(s) Pending Commissioner Review', href: `${ctx.baseUrl}/${ctx.year}/csetup?L=${ctx.leagueId}&C=REVTRAD` }
            ];

            doc.querySelectorAll('#trades td').forEach((td) => {
                const txt = (td.textContent || '').toLowerCase();
                checks.forEach((chk) => {
                    if (txt.includes(chk.match)) {
                        const count = parseInt(td.textContent, 10);
                        if (count > 0) {
                            tradeAlerts.push({
                                text: `${count} ${chk.label}`,
                                href: chk.href
                            });
                        }
                    }
                });
            });

            return tradeAlerts;
        } catch (err) {
            return [];
        }
    }

    async function populateNotifications(notifContainers, ctx) {
        if (!notifContainers || notifContainers.length === 0) return;

        let alerts = [];
        const attrs = window.leagueAttributes || {};

        if (Number(attrs.NewPrivateMessages) > 0) {
            alerts.push({
                text: `${attrs.NewPrivateMessages} New Private Message(s)`,
                href: `${ctx.baseUrl}/${ctx.year}/mb/message_list.pl?bid=${ctx.year}${ctx.leagueId}`
            });
        }
        if (Number(attrs.PollsToVoteIn) > 0) {
            alerts.push({
                text: `${attrs.PollsToVoteIn} Poll(s) Requiring Your Vote`,
                href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=69`
            });
        }
        if (Number(attrs.PendingTradesToMe) > 0) {
            alerts.push({
                text: `${attrs.PendingTradesToMe} Trade Offer(s) Received`,
                href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=05`
            });
        }
        if (Number(attrs.PendingTradesForCommish) > 0) {
            alerts.push({
                text: `${attrs.PendingTradesForCommish} Pending Trade(s) to Approve`,
                href: `${ctx.baseUrl}/${ctx.year}/csetup?L=${ctx.leagueId}&C=REVTRAD`
            });
        }
        if (Number(attrs.PendingTradesAwaitingCommishApproval) > 0) {
            alerts.push({
                text: `${attrs.PendingTradesAwaitingCommishApproval} Trade(s) Awaiting Commish Approval`,
                href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=05`
            });
        }
        if (document.querySelector('#message_board_check .timestamp .warning')) {
            alerts.push({
                text: 'New Message Board Post',
                href: `${ctx.baseUrl}/${ctx.year}/options?L=${ctx.leagueId}&O=28`
            });
        }

        // Gather League Reminders (#league_reminders) & Homepage Notices (.homepagemessage)
        let reminders = [];
        let messages = [];

        const domReminder = document.querySelector('#league_reminders');
        const domMessages = Array.from(document.querySelectorAll('#body_home .homepagemessage:not(#league_reminders)'));

        if (domReminder || domMessages.length > 0) {
            if (domReminder) {
                reminders = extractRichNotificationCards(domReminder, 'reminder');
            }
            domMessages.forEach((msgEl) => {
                messages = messages.concat(extractRichNotificationCards(msgEl, 'notice'));
            });
            renderNotifications(notifContainers, { alerts, reminders, messages }, ctx);

            const extraTradeAlerts = await fetchTradeAlertsFallback(ctx, alerts);
            if (extraTradeAlerts.length > 0) {
                alerts = alerts.concat(extraTradeAlerts);
                renderNotifications(notifContainers, { alerts, reminders, messages }, ctx);
            }
            return;
        }

        // Render alerts immediately while fetching homepage reminders/notices & trade details if on a subpage
        renderNotifications(notifContainers, { alerts, reminders, messages }, ctx);

        if (!ctx.leagueId) return;

        try {
            const [homeResult, extraTradeAlerts] = await Promise.all([
                fetch(`${ctx.sameOriginHomeUrl}`, { credentials: 'same-origin' })
                    .then((resp) => (resp.ok ? resp.text() : ''))
                    .catch(() => ''),
                fetchTradeAlertsFallback(ctx, alerts)
            ]);

            if (extraTradeAlerts.length > 0) {
                alerts = alerts.concat(extraTradeAlerts);
            }

            if (homeResult) {
                const doc = new DOMParser().parseFromString(homeResult, 'text/html');
                const fetchedReminder = doc.querySelector('#league_reminders');
                if (fetchedReminder) {
                    reminders = extractRichNotificationCards(fetchedReminder, 'reminder');
                }
                doc.querySelectorAll('.homepagemessage:not(#league_reminders)').forEach((msgEl) => {
                    messages = messages.concat(extractRichNotificationCards(msgEl, 'notice'));
                });
            }

            renderNotifications(notifContainers, { alerts, reminders, messages }, ctx);
        } catch (err) {
            console.warn(`${tag} Could not fetch homepage reminders/notices:`, err);
        }
    }

    // =========================================================================
    // 6. Utility Popover Builder (Shared by Desktop & Mobile)
    // =========================================================================
    function buildUtilityControls(ctx) {
        // 1. Player Search Control
        const searchBtn = document.createElement('button');
        searchBtn.type = 'button';
        searchBtn.className = 'dnfl-util-btn';
        searchBtn.title = 'Player Search';
        searchBtn.setAttribute('aria-label', 'Player Search');
        searchBtn.setAttribute('aria-expanded', 'false');
        searchBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>';

        const searchPopover = document.createElement('div');
        searchPopover.className = 'dnfl-util-popover';

        const searchHeader = document.createElement('div');
        searchHeader.className = 'dnfl-account-header';
        searchHeader.textContent = 'Player Search';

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
        searchInput.placeholder = 'Enter player name...';
        searchInput.setAttribute('aria-label', 'Player name');

        const searchSubmit = document.createElement('button');
        searchSubmit.type = 'submit';
        searchSubmit.textContent = 'Go';

        searchForm.appendChild(searchInput);
        searchForm.appendChild(searchSubmit);
        searchPopover.appendChild(searchHeader);
        searchPopover.appendChild(searchForm);

        bindPopoverToggle(searchBtn, searchPopover);

        // 2. Notifications Control
        const notifBtn = document.createElement('button');
        notifBtn.type = 'button';
        notifBtn.className = 'dnfl-util-btn dnfl-notif-btn';
        notifBtn.title = 'Notifications';
        notifBtn.setAttribute('aria-label', 'Notifications');
        notifBtn.setAttribute('aria-expanded', 'false');
        notifBtn.innerHTML = '<i class="fa-solid fa-bell" aria-hidden="true"></i><span class="dnfl-notif-badge" style="display:none"></span>';
        const notifBadge = notifBtn.querySelector('.dnfl-notif-badge');

        const notifPopover = document.createElement('div');
        notifPopover.className = 'dnfl-util-popover dnfl-notif-popover';

        const notifHeader = document.createElement('div');
        notifHeader.className = 'dnfl-account-header';
        notifHeader.textContent = 'Notifications';

        const notifBody = document.createElement('div');
        notifBody.className = 'dnfl-notif-body';

        notifPopover.appendChild(notifHeader);
        notifPopover.appendChild(notifBody);

        bindPopoverToggle(notifBtn, notifPopover);

        // 3. User Account / Settings Control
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
            notifBtn,
            notifBadge,
            notifPopover,
            notifBody,
            accountBtn,
            accountPopover,
            accountHeader,
            accountList
        };
    }

    // =========================================================================
    // 7. 2-Level Mobile Split Drawer Builder
    // =========================================================================
    function buildMobileShell(menuEl, desktopList, ctx, accountContainers, notifContainers) {
        if (menuEl.querySelector('.dnfl-mobile-bar')) return;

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
        mobileRight.appendChild(mobileUtils.notifBtn);
        mobileRight.appendChild(mobileUtils.notifPopover);
        mobileRight.appendChild(mobileUtils.accountBtn);
        mobileRight.appendChild(mobileUtils.accountPopover);

        accountContainers.push({
            listEl: mobileUtils.accountList,
            headerEl: mobileUtils.accountHeader
        });

        notifContainers.push({
            btnEl: mobileUtils.notifBtn,
            badgeEl: mobileUtils.notifBadge,
            bodyEl: mobileUtils.notifBody
        });

        mobileBar.appendChild(mobileLeft);
        mobileBar.appendChild(mobileRight);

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
    // 8. Responsive Table Wrapper Helper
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
    // 9. Master Shell Initialization
    // =========================================================================
    function initMflShell(menuEl) {
        if (!menuEl || menuEl.dataset.dnflShellInit === 'true') return;
        menuEl.dataset.dnflShellInit = 'true';

        const desktopList = menuEl.querySelector(':scope > ul');
        if (!desktopList) return;

        const ctx = getMflContext();
        const accountContainers = [];
        const notifContainers = [];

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
            utilLi.appendChild(desktopUtils.notifBtn);
            utilLi.appendChild(desktopUtils.notifPopover);
            utilLi.appendChild(desktopUtils.accountBtn);
            utilLi.appendChild(desktopUtils.accountPopover);

            accountContainers.push({
                listEl: desktopUtils.accountList,
                headerEl: desktopUtils.accountHeader
            });

            notifContainers.push({
                btnEl: desktopUtils.notifBtn,
                badgeEl: desktopUtils.notifBadge,
                bodyEl: desktopUtils.notifBody
            });

            desktopList.appendChild(utilLi);
        }

        // 3. Build Mobile Header Bar & 2-Level Split Drawer
        buildMobileShell(menuEl, desktopList, ctx, accountContainers, notifContainers);

        // 4. Populate Account / Welcome Links & Notifications
        populateAccountMenus(accountContainers, ctx);
        populateNotifications(notifContainers, ctx);

        // 5. Reveal Home Notices/Reminders if navigated via #league_reminders or #dnfl_notices
        revealHomeSection(window.location.hash);
        window.addEventListener('hashchange', () => {
            revealHomeSection(window.location.hash);
        });

        // 6. Wrap Standard MFL Report Tables
        wrapReportTables();

        // 7. Global Close Handlers for Popovers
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
    // 10. Bootstrap Execution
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
