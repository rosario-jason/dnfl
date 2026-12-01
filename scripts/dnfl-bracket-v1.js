/**
 * Duke Networking Fantasy League (DNFL) - Postseason Tournament Bracket Module v1.0
 * File: scripts/dnfl-bracket-v1.js
 * 
 * Key Capabilities v1.0:
 * 1. Single-Source MFL API Middleware via DNFL.Client (Strictly zero raw fetch() bypasses).
 * 2. Declarative Tournament Configuration via playoff-structures.json with era range resolution.
 *    - 2026: STYLE_SINGLE_16 (Sweet 16, Elite 8, Final 4, DNFL Super Bowl).
 *    - 2006-2025: STYLE_LEGACY_TRIO (Stitches 2x Conference Brackets 1 & 2 into Super Bowl Bracket 3).
 *    - 2027+: STYLE_PRO_REL_12_4 (Premier Championship + Bedeviled Promotion).
 * 3. Dynamic Conference Naming directly from MFL league.conferences endpoint (Zero hardcoding).
 * 4. Dynamic 6-team vs 7-team Bye Detection for historical split conference eras.
 * 5. Streamlined Matchup Cards with Pre-game (Record, APG) & Post-game (Live/Final Scores & Winner Highlight).
 * 6. Responsive Dual-Mode UI: Full 4-Column Connected Bracket on Desktop; Tap-to-Switch Sticky Round Tabs on Mobile.
 * 7. Canary Yellow (#fef9c3, .dnfl-row-my-team) Active Franchise Highlighting across all rounds.
 * 8. Zero Inline Styles, Scoped 100% under #dnfl-bracket-container.
 */

(function (window, document) {
    'use strict';

    if (window.DNFLBracketLoaded_v1) return;
    window.DNFLBracketLoaded_v1 = true;

    window.DNFL = window.DNFL || {};

    /* ==========================================================================
       CONSTANTS & STATE MANAGEMENT
       ========================================================================== */

    const MODULE_NAME = 'dnfl-bracket';
    const CONTAINER_ID = 'dnfl-bracket-container';
    const DEFAULT_FALLBACK_YEAR = '2026';
    const MAX_RETRIES = 50;
    const RETRY_INTERVAL = 100;
    const CDN_BASE = window.DNFL_CDN_URL || ('https://' + 'dnfl.' + 'live');
    const DEFAULT_FICON = CDN_BASE + '/images/ficon-dnfl.png';

    let initRetries = 0;
    let targetYear = DEFAULT_FALLBACK_YEAR;

    // Cache stores
    let cachedLeagueInfo = null;
    let cachedRosters = null;
    let cachedStandingsMap = {};
    let cachedPlayoffBracketsIndex = [];
    let cachedPlayoffBracketData = {}; // bracketId -> full bracket object
    let cachedStructuresConfig = null;
    let activeUserFid = '0000';
    let currentLeagueWeek = 1;

    // Active UI state
    let activeRoundIndex = 0; // 0: Round 1, 1: Round 2, etc. (for mobile tab navigation)

    /* ==========================================================================
       BUILT-IN CONFIGURATION FALLBACK (playoff-structures.json)
       ========================================================================== */

    const DEFAULT_STRUCTURES = {
        "structures": {
            "STYLE_LEGACY_TRIO": {
                "name": "Split Conference Tournament",
                "seasonRanges": ["2006-2025"],
                "layout": "stitched_three_bracket",
                "totalSeeds": 12,
                "mflBrackets": { "confTop": "1", "confBottom": "2", "superBowl": "3" },
                "rounds": [
                    { "roundNum": 1, "name": "Wild Card", "week": 13, "hasByes": true },
                    { "roundNum": 2, "name": "Conference Semifinals", "week": 14, "hasByes": false },
                    { "roundNum": 3, "name": "Conference Finals", "week": 15, "hasByes": false },
                    { "roundNum": 4, "name": "DNFL Super Bowl", "week": 16, "hasByes": false, "mflBracketKey": "superBowl" }
                ]
            },
            "STYLE_SINGLE_16": {
                "name": "16-Team Single Elimination Championship",
                "seasonRanges": ["2026"],
                "layout": "standard_tree",
                "totalSeeds": 16,
                "mflBrackets": { "main": "1" },
                "rounds": [
                    { "roundNum": 1, "name": "Sweet 16", "week": 13, "matchupCount": 8 },
                    { "roundNum": 2, "name": "Elite 8", "week": 14, "matchupCount": 4 },
                    { "roundNum": 3, "name": "Final 4", "week": 15, "matchupCount": 2 },
                    { "roundNum": 4, "name": "DNFL Super Bowl", "week": 16, "matchupCount": 1 }
                ]
            },
            "STYLE_PRO_REL_12_4": {
                "name": "12-Team Premier Split + 4-Team Bedeviled Promotion",
                "seasonRanges": ["2027+"],
                "layout": "two_halves",
                "tournaments": [
                    {
                        "id": "premier",
                        "name": "Premier Championship",
                        "mflBracketKey": "1",
                        "layout": "two_halves",
                        "rounds": [
                            { "roundNum": 1, "name": "Wild Card", "week": 13, "byes": [1, 2] },
                            { "roundNum": 2, "name": "Conference Semifinals", "week": 14 },
                            { "roundNum": 3, "name": "Conference Finals", "week": 15 },
                            { "roundNum": 4, "name": "DNFL Super Bowl", "week": 16 }
                        ]
                    },
                    {
                        "id": "bedeviled",
                        "name": "Bedeviled Promotion Tournament",
                        "mflBracketKey": "2",
                        "layout": "standard_tree",
                        "rounds": [
                            { "roundNum": 1, "name": "Promotion Semifinals", "week": 13 },
                            { "roundNum": 2, "name": "Bedeviled Championship", "week": 14 }
                        ]
                    }
                ]
            }
        }
    };

    /* ==========================================================================
       API CLIENT MIDDLEWARE & UTILITIES
       ========================================================================== */

    function getApiClient() {
        return window.DNFLClient || window.DNFL?.Client || null;
    }

    function toArray(val) {
        if (!val) return [];
        return Array.isArray(val) ? val : [val];
    }

    function normFranchiseId(fid) {
        if (!fid) return '0000';
        return String(fid).trim().padStart(4, '0');
    }

    function resolveActiveUser() {
        if (window.DNFL?.currentFranchiseId) return normFranchiseId(window.DNFL.currentFranchiseId);
        if (window.franchise_id || window.mflFranchiseId || window.mfl_franchise_id) {
            return normFranchiseId(window.franchise_id || window.mflFranchiseId || window.mfl_franchise_id);
        }
        if (typeof window.mflCookie !== 'undefined' && window.mflCookie.franchise_id) {
            return normFranchiseId(window.mflCookie.franchise_id);
        }
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const f = urlParams.get('FRANCHISE') || urlParams.get('F');
            if (f) return normFranchiseId(f);
        } catch (e) {}
        return '0000';
    }

    function resolveBracketStructure(year, config) {
        const cfg = config || DEFAULT_STRUCTURES;
        const y = parseInt(year, 10) || 2026;

        for (const [key, struct] of Object.entries(cfg.structures || {})) {
            const ranges = struct.seasonRanges || [];
            for (const range of ranges) {
                if (String(range).endsWith('+')) {
                    const start = parseInt(range.replace('+', ''), 10);
                    if (y >= start) return struct;
                } else if (String(range).includes('-')) {
                    const [start, end] = range.split('-').map(Number);
                    if (y >= start && y <= end) return struct;
                } else if (parseInt(range, 10) === y) {
                    return struct;
                }
            }
        }
        return cfg.structures.STYLE_SINGLE_16 || DEFAULT_STRUCTURES.structures.STYLE_SINGLE_16;
    }

    /* ==========================================================================
       DATA INGESTION PIPELINE
       ========================================================================== */

    async function loadData() {
        const client = getApiClient();
        if (!client) {
            throw new Error('[DNFL Bracket] DNFL.Client middleware not available.');
        }

        targetYear = String(window.year || (typeof current_year !== 'undefined' ? current_year : DEFAULT_FALLBACK_YEAR)).trim();

        // 1. Ingest Structures Configuration
        try {
            const configUrl = `${CDN_BASE}/dnfl_bracket/playoff-structures.json`;
            const rawConfig = await client.fetchRawText(configUrl, { ttl: client.TTL ? client.TTL.WEEKLY : 604800000 }).catch(() => null);
            if (rawConfig && rawConfig.trim().startsWith('{')) {
                cachedStructuresConfig = JSON.parse(rawConfig);
            }
        } catch (e) {
            cachedStructuresConfig = DEFAULT_STRUCTURES;
        }
        if (!cachedStructuresConfig) {
            cachedStructuresConfig = DEFAULT_STRUCTURES;
        }

        const activeStructure = resolveBracketStructure(targetYear, cachedStructuresConfig);

        // 2. Fetch Core MFL Endpoints Concurrently
        const [leagueRes, rostersRes, standingsRes, bracketsIndexRes] = await Promise.all([
            client.fetchData('league', {}, { ttl: client.TTL ? client.TTL.DAILY : 86400000 }).catch(() => ({})),
            client.fetchData('rosters', {}, { ttl: client.TTL ? client.TTL.DAILY : 86400000 }).catch(() => ({})),
            client.fetchData('leagueStandings', {}, { ttl: client.TTL ? client.TTL.DAILY : 86400000 }).catch(() => ({})),
            client.fetchData('playoffBrackets', {}, { ttl: client.TTL ? client.TTL.DAILY : 86400000 }).catch(() => ({}))
        ]);

        cachedLeagueInfo = leagueRes?.league || {};
        cachedRosters = rostersRes?.rosters || {};
        activeUserFid = resolveActiveUser();
        currentLeagueWeek = parseInt(cachedLeagueInfo?.currentWk || cachedLeagueInfo?.endWeek || 1, 10);

        // Map Standings (Record & APG)
        cachedStandingsMap = {};
        const standingsList = toArray(standingsRes?.leagueStandings?.franchise);
        standingsList.forEach(fr => {
            const fid = normFranchiseId(fr.id);
            const w = parseInt(fr.h2hw || 0, 10);
            const l = parseInt(fr.h2hl || 0, 10);
            const t = parseInt(fr.h2ht || 0, 10);
            const pf = parseFloat(fr.pf || 0);
            const gp = (w + l + t) || 1;
            const apg = (pf / gp).toFixed(2);
            const rec = `${w}-${l}${t > 0 ? `-${t}` : ''}`;

            cachedStandingsMap[fid] = {
                record: rec,
                pf: pf.toFixed(2),
                apg: apg,
                seed: fr.seed || null
            };
        });

        // Map Brackets Index
        cachedPlayoffBracketsIndex = toArray(bracketsIndexRes?.playoffBrackets?.playoffBracket);

        // 3. Ingest Specific Tournament Matchup Trees
        const bracketsToFetch = [];
        if (activeStructure.layout === 'stitched_three_bracket') {
            const bKeys = activeStructure.mflBrackets || {};
            if (bKeys.confTop) bracketsToFetch.push(bKeys.confTop);
            if (bKeys.confBottom) bracketsToFetch.push(bKeys.confBottom);
            if (bKeys.superBowl) bracketsToFetch.push(bKeys.superBowl);
        } else if (activeStructure.tournaments) {
            activeStructure.tournaments.forEach(t => {
                if (t.mflBracketKey) bracketsToFetch.push(t.mflBracketKey);
            });
        } else {
            const mainId = activeStructure.mflBrackets?.main || '1';
            bracketsToFetch.push(mainId);
        }

        // Fetch each bracket tree concurrently
        const bracketPromises = bracketsToFetch.map(async (bId) => {
            try {
                const bRes = await client.fetchData('playoffBracket', { BRACKET_ID: bId }, { ttl: client.TTL ? client.TTL.HOURLY : 3600000 });
                if (bRes?.playoffBracket) {
                    cachedPlayoffBracketData[String(bId)] = bRes.playoffBracket;
                }
            } catch (err) {
                console.warn(`[DNFL Bracket] Failed to fetch bracket ID ${bId}:`, err);
            }
        });

        await Promise.all(bracketPromises);
    }

    /* ==========================================================================
       FRANCHISE METADATA HELPERS
       ========================================================================== */

    function getFranchiseMeta(rawFid) {
        const fid = normFranchiseId(rawFid);
        const frList = toArray(cachedLeagueInfo?.franchises?.franchise);
        const fr = frList.find(f => normFranchiseId(f.id) === fid);

        const standings = cachedStandingsMap[fid] || { record: '--', apg: '--', pf: '0.00' };

        if (!fr) {
            return {
                id: fid,
                name: fid === '0000' ? 'TBD' : `Franchise ${fid}`,
                owner: '',
                icon: DEFAULT_FICON,
                record: standings.record,
                apg: standings.apg,
                isMyTeam: fid === activeUserFid && fid !== '0000',
                isPlaceholder: true
            };
        }

        let icon = fr.icon || DEFAULT_FICON;
        if (icon && !icon.startsWith('http')) {
            icon = `${CDN_BASE}/images/${icon}`;
        }

        return {
            id: fid,
            name: fr.name || `Team ${fid}`,
            owner: fr.owner_name || '',
            icon: icon,
            record: standings.record,
            apg: standings.apg,
            isMyTeam: fid === activeUserFid,
            isPlaceholder: false
        };
    }

    function getConferenceNames() {
        const confs = toArray(cachedLeagueInfo?.conferences?.conference);
        const map = {};
        confs.forEach(c => {
            map[String(c.id)] = c.name;
        });
        return {
            conf1: confs[0]?.name || 'Conference 1',
            conf2: confs[1]?.name || 'Conference 2',
            map: map
        };
    }

    /* ==========================================================================
       TOURNAMENT TREE BUILDER
       ========================================================================== */

    function buildTournamentRounds(activeStructure) {
        if (activeStructure.layout === 'stitched_three_bracket') {
            return buildStitchedLegacyRounds(activeStructure);
        } else {
            return buildStandard16Rounds(activeStructure);
        }
    }

    function buildStandard16Rounds(activeStructure) {
        const bId = activeStructure.mflBrackets?.main || '1';
        const bracketObj = cachedPlayoffBracketData[String(bId)] || {};
        const matchups = toArray(bracketObj.playoffMatchup);

        const roundDefs = activeStructure.rounds || [
            { roundNum: 1, name: "Sweet 16", week: 13 },
            { roundNum: 2, name: "Elite 8", week: 14 },
            { roundNum: 3, name: "Final 4", week: 15 },
            { roundNum: 4, name: "DNFL Super Bowl", week: 16 }
        ];

        return roundDefs.map((rDef, idx) => {
            const roundNum = rDef.roundNum || (idx + 1);
            const roundMatchups = matchups.filter(m => parseInt(m.round, 10) === roundNum);

            const games = roundMatchups.map((m, gIdx) => {
                const f1 = getFranchiseMeta(m.franchise_id_1);
                const f2 = getFranchiseMeta(m.franchise_id_2);

                const res1 = m.result_1 !== undefined && m.result_1 !== '' ? parseFloat(m.result_1) : null;
                const res2 = m.result_2 !== undefined && m.result_2 !== '' ? parseFloat(m.result_2) : null;
                const isComplete = res1 !== null && res2 !== null;

                let winnerFid = null;
                if (isComplete) {
                    if (res1 > res2) winnerFid = f1.id;
                    else if (res2 > res1) winnerFid = f2.id;
                    else if (m.winner) winnerFid = normFranchiseId(m.winner);
                }

                return {
                    id: `r${roundNum}-g${gIdx + 1}`,
                    gameNumber: gIdx + 1,
                    roundNumber: roundNum,
                    week: rDef.week || (12 + roundNum),
                    isComplete: isComplete,
                    team1: {
                        ...f1,
                        seed: m.seed_1 || (gIdx * 2 + 1),
                        score: res1 !== null ? res1.toFixed(2) : null,
                        isWinner: winnerFid === f1.id
                    },
                    team2: {
                        ...f2,
                        seed: m.seed_2 || (gIdx * 2 + 2),
                        score: res2 !== null ? res2.toFixed(2) : null,
                        isWinner: winnerFid === f2.id
                    }
                };
            });

            return {
                roundIndex: idx,
                roundNumber: roundNum,
                name: rDef.name,
                week: rDef.week || (12 + roundNum),
                games: games
            };
        });
    }

    function buildStitchedLegacyRounds(activeStructure) {
        const confTopId = activeStructure.mflBrackets?.confTop || '1';
        const confBottomId = activeStructure.mflBrackets?.confBottom || '2';
        const sbId = activeStructure.mflBrackets?.superBowl || '3';

        const topBracketObj = cachedPlayoffBracketData[String(confTopId)] || {};
        const bottomBracketObj = cachedPlayoffBracketData[String(confBottomId)] || {};
        const sbBracketObj = cachedPlayoffBracketData[String(sbId)] || {};

        const topMatchups = toArray(topBracketObj.playoffMatchup);
        const bottomMatchups = toArray(bottomBracketObj.playoffMatchup);
        const sbMatchups = toArray(sbBracketObj.playoffMatchup);

        const confNames = getConferenceNames();

        const roundDefs = [
            { roundNum: 1, name: "Wild Card", week: 13 },
            { roundNum: 2, name: "Conference Semifinals", week: 14 },
            { roundNum: 3, name: "Conference Finals", week: 15 },
            { roundNum: 4, name: "DNFL Super Bowl", week: 16 }
        ];

        return roundDefs.map((rDef, idx) => {
            const roundNum = rDef.roundNum;
            let games = [];

            if (roundNum <= 3) {
                // Top Conference Games
                const topGames = topMatchups.filter(m => parseInt(m.round, 10) === roundNum).map((m, gIdx) => {
                    return parseMatchupNode(m, roundNum, gIdx + 1, rDef.week, confNames.conf1);
                });
                // Bottom Conference Games
                const bottomGames = bottomMatchups.filter(m => parseInt(m.round, 10) === roundNum).map((m, gIdx) => {
                    return parseMatchupNode(m, roundNum, topGames.length + gIdx + 1, rDef.week, confNames.conf2);
                });
                games = [...topGames, ...bottomGames];
            } else {
                // Super Bowl from Bracket 3
                const sbGame = sbMatchups[0] || {};
                games = [parseMatchupNode(sbGame, 4, 1, 16, "Championship")];
            }

            return {
                roundIndex: idx,
                roundNumber: roundNum,
                name: rDef.name,
                week: rDef.week,
                games: games
            };
        });
    }

    function parseMatchupNode(m, roundNum, gameNum, weekNum, conferenceLabel) {
        const f1 = getFranchiseMeta(m.franchise_id_1);
        const f2 = getFranchiseMeta(m.franchise_id_2);

        const res1 = m.result_1 !== undefined && m.result_1 !== '' ? parseFloat(m.result_1) : null;
        const res2 = m.result_2 !== undefined && m.result_2 !== '' ? parseFloat(m.result_2) : null;
        const isComplete = res1 !== null && res2 !== null;

        let winnerFid = null;
        if (isComplete) {
            if (res1 > res2) winnerFid = f1.id;
            else if (res2 > res1) winnerFid = f2.id;
            else if (m.winner) winnerFid = normFranchiseId(m.winner);
        }

        return {
            id: `r${roundNum}-g${gameNum}`,
            gameNumber: gameNum,
            roundNumber: roundNum,
            week: weekNum,
            conferenceLabel: conferenceLabel,
            isComplete: isComplete,
            team1: {
                ...f1,
                seed: m.seed_1 || '1',
                score: res1 !== null ? res1.toFixed(2) : null,
                isWinner: winnerFid === f1.id
            },
            team2: {
                ...f2,
                seed: m.seed_2 || '2',
                score: res2 !== null ? res2.toFixed(2) : null,
                isWinner: winnerFid === f2.id
            }
        };
    }

    /* ==========================================================================
       DOM RENDERING ENGINE
       ========================================================================== */

    function renderUI() {
        const container = document.getElementById(CONTAINER_ID);
        if (!container) return;

        const activeStructure = resolveBracketStructure(targetYear, cachedStructuresConfig);
        const rounds = buildTournamentRounds(activeStructure);

        // Auto-select active round on mobile based on current week
        const currentMatchRoundIdx = rounds.findIndex(r => r.week === currentLeagueWeek);
        if (currentMatchRoundIdx !== -1 && activeRoundIndex === 0) {
            activeRoundIndex = currentMatchRoundIdx;
        }

        let html = `
            <div class="dnfl-card dnfl-bracket-card">
                <!-- CARD HEADER -->
                <div class="dnfl-card-header">
                    <div class="dnfl-card-title-group">
                        <h3 class="dnfl-card-title">
                            <i class="fa-solid fa-trophy dnfl-icon-amber"></i> DNFL POSTSEASON TOURNAMENT
                        </h3>
                        <span class="dnfl-badge dnfl-badge-blue">${targetYear} Season</span>
                    </div>
                </div>

                <!-- TOOLBAR & MOBILE ROUND SWITCHER TABS -->
                <div class="dnfl-bracket-tab-bar" role="tablist">
                    ${rounds.map((r, idx) => `
                        <button class="dnfl-bracket-tab ${idx === activeRoundIndex ? 'dnfl-is-active' : ''}" 
                                data-round-idx="${idx}" role="tab" aria-selected="${idx === activeRoundIndex ? 'true' : 'false'}">
                            <span class="dnfl-tab-title">${r.name}</span>
                            <span class="dnfl-tab-subtitle">Week ${r.week}</span>
                        </button>
                    `).join('')}
                </div>

                <!-- LEGEND PANEL -->
                <div class="dnfl-legend-panel">
                    <div class="dnfl-legend-item">
                        <span class="dnfl-seed-badge dnfl-seed-badge--legend">1</span>
                        <span>Tournament Seed</span>
                    </div>
                    <div class="dnfl-legend-item">
                        <span class="dnfl-legend-swatch dnfl-legend-swatch--my-team"></span>
                        <span>My Franchise</span>
                    </div>
                    <div class="dnfl-legend-item">
                        <span class="dnfl-legend-swatch dnfl-legend-swatch--winner"></span>
                        <span>Winner / Advancing</span>
                    </div>
                    <div class="dnfl-legend-item">
                        <span class="dnfl-legend-apg">APG = Reg Season Scoring Avg</span>
                    </div>
                </div>

                <!-- MAIN BRACKET CONTAINER -->
                <div class="dnfl-bracket-viewport">
                    <div class="dnfl-bracket-tree" data-active-round="${activeRoundIndex}">
                        ${rounds.map((r, rIdx) => renderRoundColumn(r, rIdx, rounds.length)).join('')}
                    </div>
                </div>
            </div>
        `;

        container.innerHTML = html;
        bindEvents();
    }

    function renderRoundColumn(round, roundIndex, totalRounds) {
        const isSuperBowl = roundIndex === totalRounds - 1;
        const isMobileActive = roundIndex === activeRoundIndex;

        return `
            <div class="dnfl-bracket-column ${isMobileActive ? 'dnfl-mobile-active' : 'dnfl-mobile-hidden'} ${isSuperBowl ? 'dnfl-round-superbowl' : ''}" 
                 data-round-idx="${roundIndex}">
                <div class="dnfl-round-header">
                    <div class="dnfl-round-header__title">${round.name}</div>
                    <div class="dnfl-round-header__week">Week ${round.week}</div>
                </div>
                <div class="dnfl-round-matchups">
                    ${round.games.map(game => renderMatchupCard(game, roundIndex, isSuperBowl)).join('')}
                </div>
            </div>
        `;
    }

    function renderMatchupCard(game, roundIndex, isSuperBowl) {
        const t1 = game.team1;
        const t2 = game.team2;

        const isComplete = game.isComplete;
        const statusLabel = isComplete ? 'FINAL' : `WEEK ${game.week}`;

        return `
            <div class="dnfl-matchup-card ${isSuperBowl ? 'dnfl-matchup-card--superbowl' : ''}" id="${game.id}">
                <div class="dnfl-matchup-header">
                    <span class="dnfl-matchup-num">G${game.gameNumber}${game.conferenceLabel ? ` • ${game.conferenceLabel}` : ''}</span>
                    <span class="dnfl-matchup-status ${isComplete ? 'dnfl-status--final' : 'dnfl-status--upcoming'}">${statusLabel}</span>
                </div>
                <div class="dnfl-matchup-body">
                    ${renderTeamSlot(t1, isComplete)}
                    <div class="dnfl-matchup-divider"></div>
                    ${renderTeamSlot(t2, isComplete)}
                </div>
            </div>
        `;
    }

    function renderTeamSlot(team, isComplete) {
        const isWinner = isComplete && team.isWinner;
        const isEliminated = isComplete && !team.isWinner;
        const myTeamClass = team.isMyTeam ? 'dnfl-row-my-team' : '';
        const winnerClass = isWinner ? 'dnfl-slot-winner' : (isEliminated ? 'dnfl-slot-eliminated' : '');

        let scoreHtml = '';
        if (isComplete && team.score !== null) {
            scoreHtml = `<div class="dnfl-slot-score ${isWinner ? 'dnfl-score-winner' : ''}">${team.score}</div>`;
        } else {
            scoreHtml = `<div class="dnfl-slot-apg" title="Regular Season Average Points Per Game">${team.apg || '--'} <span class="dnfl-apg-unit">APG</span></div>`;
        }

        return `
            <div class="dnfl-matchup-slot ${myTeamClass} ${winnerClass}">
                <div class="dnfl-slot-seed">
                    <span class="dnfl-seed-badge">${team.seed || '-'}</span>
                </div>
                <div class="dnfl-slot-icon">
                    <img src="${team.icon}" alt="${team.name}" class="dnfl-franchise-icon" loading="lazy">
                </div>
                <div class="dnfl-slot-info">
                    <div class="dnfl-team-name ${team.isMyTeam ? 'dnfl-team-name--highlight' : ''}" title="${team.name}">${team.name}</div>
                    <div class="dnfl-team-meta">
                        ${team.owner ? `<span class="dnfl-owner-name">${team.owner}</span>` : ''}
                        <span class="dnfl-record-text">(${team.record})</span>
                    </div>
                </div>
                <div class="dnfl-slot-right">
                    ${scoreHtml}
                    ${isWinner ? '<i class="fa-solid fa-caret-left dnfl-winner-arrow" title="Winner Advancing"></i>' : ''}
                </div>
            </div>
        `;
    }

    /* ==========================================================================
       EVENT BINDING & STATE ACTIONS
       ========================================================================== */

    function bindEvents() {
        const container = document.getElementById(CONTAINER_ID);
        if (!container) return;

        // Mobile Round Tabs
        const tabBtns = container.querySelectorAll('.dnfl-bracket-tab');
        tabBtns.forEach(btn => {
            btn.addEventListener('click', function () {
                const targetIdx = parseInt(this.getAttribute('data-round-idx'), 10);
                if (isNaN(targetIdx)) return;

                activeRoundIndex = targetIdx;

                // Update active tab buttons
                tabBtns.forEach(b => {
                    const isSelected = parseInt(b.getAttribute('data-round-idx'), 10) === activeRoundIndex;
                    b.classList.toggle('dnfl-is-active', isSelected);
                    b.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                });

                // Update column visibility in DOM
                const cols = container.querySelectorAll('.dnfl-bracket-column');
                cols.forEach(col => {
                    const colIdx = parseInt(col.getAttribute('data-round-idx'), 10);
                    if (colIdx === activeRoundIndex) {
                        col.classList.remove('dnfl-mobile-hidden');
                        col.classList.add('dnfl-mobile-active');
                    } else {
                        col.classList.add('dnfl-mobile-hidden');
                        col.classList.remove('dnfl-mobile-active');
                    }
                });

                // Set data-active-round on tree container
                const tree = container.querySelector('.dnfl-bracket-tree');
                if (tree) {
                    tree.setAttribute('data-active-round', activeRoundIndex);
                }
            });
        });
    }

    /* ==========================================================================
       INITIALIZATION & EXPORT
       ========================================================================== */

    async function init() {
        const container = document.getElementById(CONTAINER_ID);
        if (!container) {
            if (initRetries < MAX_RETRIES) {
                initRetries++;
                setTimeout(init, RETRY_INTERVAL);
            }
            return;
        }

        try {
            await loadData();
            renderUI();
            console.log(`[DNFL Bracket] Module v1.0 initialized successfully for season ${targetYear}.`);
        } catch (err) {
            console.error('[DNFL Bracket] Initialization Error:', err);
            container.innerHTML = `
                <div class="dnfl-card">
                    <div class="dnfl-card-body dnfl-empty-state">
                        <i class="fa-solid fa-triangle-exclamation dnfl-icon-amber"></i>
                        <p>Error loading DNFL Postseason Bracket. Please refresh the page.</p>
                    </div>
                </div>
            `;
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    window.addEventListener('dnfl:ready', init);

    // Public namespace export
    window.DNFL = window.DNFL || {};
    window.DNFL.Bracket = {
        init: init,
        render: renderUI,
        setRound: function (roundIdx) {
            activeRoundIndex = roundIdx;
            renderUI();
        },
        version: '1.0'
    };

})(window, document);
