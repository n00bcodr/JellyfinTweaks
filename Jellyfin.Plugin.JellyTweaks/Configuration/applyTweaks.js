(function() {
    'use strict';

    const pluginId = 'dfee3828-01df-49df-85b1-5c2b75e5ea1a';
    let checkInterval;

    // Helper function to set a localStorage item
    function setStorageItem(userId, key, value) {
        localStorage.setItem(`${userId}-${key}`, value);
    }

    // Ported from jellyfin-web's own isMobile() (scripts/browser.js).
    function isMobileDevice() {
        var ua = (navigator.userAgent || '').toLowerCase();
        var terms = ['mobi', 'ipad', 'iphone', 'ipod', 'silk', 'gt-p1000', 'nexus 7', 'kindle fire', 'opera mini'];
        return terms.some(function (term) {
            return ua.indexOf(term) !== -1;
        });
    }

    // Ported from jellyfin-web's own isTv() (scripts/browser.js). TVs pick their own layout.
    function isTvDevice() {
        var ua = (navigator.userAgent || '').toLowerCase();
        if (ua.indexOf('oculusbrowser') !== -1) {
            return false;
        }
        return ['tv', 'viera', 'titanos', 'netcast', 'web0s', 'tizen'].some(function (term) {
            return ua.indexOf(term) !== -1;
        });
    }

    // 'legacy' isn't a real jellyfin-web value -- it picks desktop-legacy/mobile-legacy
    // per device, the same way jellyfin-web's own 'modern' auto-picks its sub-flag.
    function resolveDisplayMode(mode, mobile) {
        return mode === 'legacy' ? (mobile ? 'mobile-legacy' : 'desktop-legacy') : mode;
    }

    function runTweaks(userId) {
        console.log(`[JellyTweaks] User ID found: ${userId}. Applying settings...`);
        ApiClient.ajax({
            type: 'GET',
            url: ApiClient.getUrl('/JellyTweaks/public-config'),
            dataType: 'json'
        }).then(config => {
            console.log('[JellyTweaks] Fetched public configuration:', config);

            if (config.DisableAllTweaks) {
                console.log('[JellyTweaks] Disabled via the master switch. Skipping.');
                return;
            }

            if (config.DefaultLibraryPageSize != null) {
                setStorageItem(userId, 'libraryPageSize', config.DefaultLibraryPageSize);
            }
            if (config.MaxDaysNextUp != null) {
                setStorageItem(userId, 'maxDaysForNextUp', config.MaxDaysNextUp);
            }
            // Tri-state: null means "unmanaged", leave it alone.
            if (config.EnableBackdropsByDefault != null) {
                setStorageItem(userId, 'enableBackdrops', config.EnableBackdropsByDefault);
            }
            if (config.EnableDetailsBannerByDefault != null) {
                setStorageItem(userId, 'detailsBanner', config.EnableDetailsBannerByDefault);
            }
            if (config.ForceEnableThemeMusic != null) {
                setStorageItem(userId, 'enableThemeSongs', config.ForceEnableThemeMusic);
            }
            if (config.ForceEnableThemeVideos != null) {
                setStorageItem(userId, 'enableThemeVideos', config.ForceEnableThemeVideos);
            }
            if (config.ForceDisableNextVideoInfo != null) {
                setStorageItem(userId, 'enableNextVideoInfoOverlay', !config.ForceDisableNextVideoInfo);
            }
            if (config.ForceEnableRewatchingInNextUp != null) {
                setStorageItem(userId, 'enableRewatchingInNextUp', config.ForceEnableRewatchingInNextUp);
            }
            // NOTE: useEpisodeImagesInNextUpAndResume is intentionally NOT written to
            // localStorage here. jellyfin-web's userSettings.js reads/writes this one
            // specific setting with enableOnServer=true, meaning it comes from the
            // server-side "usersettings" DisplayPreferences (CustomPrefs), not
            // localStorage, so a localStorage write here would silently do nothing.
            // It's applied below in applyForcedDisplayPreferences() instead.

            // Playback Behavior (per-user localStorage, enableOnServer:false)
            if (config.ForceEnableCinemaMode != null) {
                setStorageItem(userId, 'enableCinemaMode', config.ForceEnableCinemaMode);
            }
            if (config.ForceEnableVideoRemainingTime != null) {
                setStorageItem(userId, 'enableVideoRemainingTime', config.ForceEnableVideoRemainingTime);
            }
            if (config.ForceEnableFastFadein != null) {
                setStorageItem(userId, 'fastFadein', config.ForceEnableFastFadein);
            }
            if (config.ForceEnableBlurhash != null) {
                setStorageItem(userId, 'blurhash', config.ForceEnableBlurhash);
            }
            if (config.ForceSelectAudioNormalization) {
                setStorageItem(userId, 'selectAudioNormalization', config.ForceSelectAudioNormalization);
            }
            if (config.ForceStillWatchingPrompt) {
                setStorageItem(userId, 'stillWatchingPrompt', config.ForceStillWatchingPrompt);
            }
            // Media Segment Actions (per-user localStorage, userSettings.get(..., false))
            ['Intro', 'Preview', 'Recap', 'Commercial', 'Outro'].forEach(function (type) {
                var action = config['ForceSegmentAction' + type];
                if (action) {
                    setStorageItem(userId, 'segmentTypeAction__' + type, action);
                }
            });

            // Audio & Subtitle (additional; per-user localStorage)
            if (config.ForceAllowedAudioChannels) {
                setStorageItem(userId, 'allowedAudioChannels', config.ForceAllowedAudioChannels);
            }
            if (config.ForcePreferFmp4HlsContainer != null) {
                setStorageItem(userId, 'preferFmp4HlsContainer', config.ForcePreferFmp4HlsContainer);
            }
            if (config.ForceLimitSegmentLength != null) {
                setStorageItem(userId, 'limitSegmentLength', config.ForceLimitSegmentLength);
            }

            // Branding & Screensaver (per-user localStorage)
            if (config.ForceAppTheme) {
                setStorageItem(userId, 'appTheme', config.ForceAppTheme);
            }
            if (config.ForceScreensaver) {
                setStorageItem(userId, 'screensaver', config.ForceScreensaver);
            }
            if (config.ForceScreensaverTime != null) {
                setStorageItem(userId, 'screensaverTime', config.ForceScreensaverTime);
            }
            if (config.ForceBackdropScreensaverInterval != null) {
                setStorageItem(userId, 'backdropScreensaverInterval', config.ForceBackdropScreensaverInterval);
            }
            if (config.ForceSlideshowInterval != null) {
                setStorageItem(userId, 'slideshowInterval', config.ForceSlideshowInterval);
            }
            // 'auto' is the Jellyfin 12 display page's placeholder for "Auto", not a real
            // locale; stored as-is, Intl throws and the page crashes. Ignore it, and clear it
            // from browsers that already received it.
            ['language', 'datetimelocale'].forEach(function (key) {
                if (localStorage.getItem(userId + '-' + key) === 'auto') {
                    localStorage.removeItem(userId + '-' + key);
                }
            });
            if (isLocaleSet(config.ForceLanguage)) {
                setStorageItem(userId, 'language', config.ForceLanguage);
            }
            if (isLocaleSet(config.ForceDateTimeLocale)) {
                setStorageItem(userId, 'datetimelocale', config.ForceDateTimeLocale);
            }
            if (config.ForceDisableCustomCss != null) {
                setStorageItem(userId, 'disableCustomCss', config.ForceDisableCustomCss);
            }
            if (config.ForceCustomCss) {
                setStorageItem(userId, 'customCss', config.ForceCustomCss);
            }

            // Empty string means "unmanaged". Each device applies only its own field.
            var mobile = isMobileDevice();
            var displayMode = mobile ? config.MobileDisplayMode : config.DesktopDisplayMode;
            // A desktop/mobile layout forced onto a TV breaks its remote navigation.
            if (displayMode && !isTvDevice()) {
                localStorage.setItem('layout', resolveDisplayMode(displayMode, mobile));
            }
            if (config.MaxVideoWidth != null) {
                localStorage.setItem('maxVideoWidth', config.MaxVideoWidth);
            }
            localStorage.setItem('limitSupportedVideoResolution', config.LimitSupportedVideoResolution);

            // Device Defaults (appSettings.js: plain localStorage, no userId prefix)
            if (config.ForceEnablePgsSubtitleRendering != null) {
                localStorage.setItem('subtitlerenderpgs', config.ForceEnablePgsSubtitleRendering);
            }
            if (config.ForceEnableAutoLogin != null) {
                localStorage.setItem('enableAutoLogin', config.ForceEnableAutoLogin);
            }
            if (config.ForceEnableGamepad != null) {
                localStorage.setItem('enableGamepad', config.ForceEnableGamepad);
            }
            if (config.ForceEnableSmoothScroll != null) {
                localStorage.setItem('enableSmoothScroll', config.ForceEnableSmoothScroll);
            }
            if (config.ForceEnableSystemExternalPlayers != null) {
                localStorage.setItem('enableSystemExternalPlayers', config.ForceEnableSystemExternalPlayers);
            }
            if (config.ForcePreferredTranscodeVideoCodec) {
                localStorage.setItem('preferredTranscodeVideoCodec', config.ForcePreferredTranscodeVideoCodec);
            }
            if (config.ForcePreferredTranscodeVideoAudioCodec) {
                localStorage.setItem('preferredTranscodeVideoAudioCodec', config.ForcePreferredTranscodeVideoAudioCodec);
            }
            if (config.ForceAlwaysBurnInSubtitleWhenTranscoding != null) {
                localStorage.setItem('alwaysBurnInSubtitleWhenTranscoding', config.ForceAlwaysBurnInSubtitleWhenTranscoding);
            }
            // subtitleburnin has no dedicated appSettings method; it's read/written as a raw
            // key by subtitlesettings.js (appSettings.get('subtitleburnin')). '' means "Auto".
            if (config.ForceSubtitleBurnInMode) {
                localStorage.setItem('subtitleburnin', config.ForceSubtitleBurnInMode);
            }
            if (config.ForceEnableDts != null) {
                localStorage.setItem('enableDts', config.ForceEnableDts);
            }
            if (config.ForceEnableTrueHd != null) {
                localStorage.setItem('enableTrueHd', config.ForceEnableTrueHd);
            }
            if (config.ForceEnableHi10p != null) {
                localStorage.setItem('enableHi10p', config.ForceEnableHi10p);
            }
            if (config.ForceDisableVbrAudio != null) {
                localStorage.setItem('disableVbrAudio', config.ForceDisableVbrAudio);
            }
            if (config.ForceAlwaysRemuxFlac != null) {
                localStorage.setItem('alwaysRemuxFlac', config.ForceAlwaysRemuxFlac);
            }
            if (config.ForceAlwaysRemuxMp3 != null) {
                localStorage.setItem('alwaysRemuxMp3', config.ForceAlwaysRemuxMp3);
            }
            if (config.ForceAspectRatio) {
                localStorage.setItem('aspectRatio', config.ForceAspectRatio);
            }
            if (config.ForceMaxStaticMusicBitrate != null) {
                localStorage.setItem('maxStaticMusicBitrate', config.ForceMaxStaticMusicBitrate);
            }
            if (config.ForceMaxChromecastBitrate != null) {
                // appSettings.js's own (historical) key name for this setting.
                localStorage.setItem('chromecastBitrate1', config.ForceMaxChromecastBitrate);
            }
            (config.BitrateOverrides || []).forEach(function (override) {
                if (!override.MediaType) {
                    return;
                }
                var suffix = override.MediaType + '-' + (override.InNetwork ? 'true' : 'false');
                if (override.AutoDetect != null) {
                    localStorage.setItem('enableautobitratebitrate-' + suffix, override.AutoDetect);
                }
                if (override.MaxBitrate != null) {
                    localStorage.setItem('maxbitrate-' + suffix, override.MaxBitrate);
                }
            });

            console.log('[JellyTweaks] Finished applying tweaks to localStorage.');

            applyForcedSubtitleAppearance(userId, config);
            applyForcedUserConfig(userId, config);
            applyForcedDisplayPreferences(userId, config);
            installSettingsLocks(config);
        }).catch(error => {
            console.error('[JellyTweaks] Failed to fetch public plugin configuration:', error);
        });
    }

    // Subtitle appearance is a single JSON blob stored per-user in localStorage
    // (userSettings.js's getSubtitleAppearanceSettings/setSubtitleAppearanceSettings
    // both pass enableOnServer:false), keyed 'localplayersubtitleappearance3'.
    function applyForcedSubtitleAppearance(userId, config) {
        const override = config.SubtitleAppearance;
        if (!override || !override.Enabled) {
            return;
        }

        const blob = {};
        if (override.SubtitleStyling) blob.subtitleStyling = override.SubtitleStyling;
        if (override.TextSize != null) blob.textSize = override.TextSize;
        if (override.TextWeight) blob.textWeight = override.TextWeight;
        if (override.DropShadow != null) blob.dropShadow = override.DropShadow;
        if (override.Font != null) blob.font = override.Font;
        if (override.TextBackground) blob.textBackground = override.TextBackground;
        if (override.TextColor) blob.textColor = override.TextColor;
        if (override.VerticalPosition != null) blob.verticalPosition = override.VerticalPosition;
        if (override.AspectMode) blob.aspectMode = override.AspectMode;

        setStorageItem(userId, 'localplayersubtitleappearance3', JSON.stringify(blob));
        console.log('[JellyTweaks] Applied forced subtitle appearance settings:', blob);
    }

    // Audio/subtitle defaults live server-side on the user's Configuration, so they're
    // pushed through the user-configuration API instead of localStorage.
    function applyForcedUserConfig(userId, config) {
        const hasAudioLanguage = !!config.ForceAudioLanguagePreference;
        const hasSubtitleLanguage = !!config.ForceSubtitleLanguagePreference;
        const hasSubtitleMode = !!config.ForceSubtitleMode;
        const hasPlayDefaultAudioTrack = config.ForcePlayDefaultAudioTrack != null;
        const hasRememberAudioSelections = config.ForceRememberAudioSelections != null;
        const hasRememberSubtitleSelections = config.ForceRememberSubtitleSelections != null;
        const hasEnableNextEpisodeAutoPlay = config.ForceEnableNextEpisodeAutoPlay != null;
        const hasHidePlayedInLatest = config.ForceHidePlayedInLatest != null;
        const hasDisplayMissingEpisodes = config.ForceDisplayMissingEpisodes != null;
        const hasEnableLocalPassword = config.ForceEnableLocalPassword != null;
        // Gated on the explicit "Manage*" flag, not list.length, since an empty list is
        // itself a valid forced value.
        const hasLatestItemsExcludes = !!config.ManageLatestItemsExcludes;
        const hasMyMediaExcludes = !!config.ManageMyMediaExcludes;
        const hasOrderedViews = !!config.ManageOrderedViews;
        const hasGroupedFolders = !!config.ManageGroupedFolders;

        if (!hasAudioLanguage && !hasSubtitleLanguage && !hasSubtitleMode &&
            !hasPlayDefaultAudioTrack && !hasRememberAudioSelections && !hasRememberSubtitleSelections &&
            !hasEnableNextEpisodeAutoPlay && !hasHidePlayedInLatest && !hasDisplayMissingEpisodes &&
            !hasEnableLocalPassword &&
            !hasLatestItemsExcludes && !hasMyMediaExcludes && !hasOrderedViews && !hasGroupedFolders) {
            return;
        }

        // Playlists and Live TV view GUIDs are generated per user, so the config stores
        // "playlists"/"livetv" tokens instead; resolve them to this user's own view GUIDs.
        const VIEW_TOKENS = ['playlists', 'livetv'];
        const needsViews = (hasMyMediaExcludes && (config.MyMediaExcludes || []).some(id => VIEW_TOKENS.indexOf(id) !== -1)) ||
            (hasOrderedViews && (config.OrderedViews || []).some(id => VIEW_TOKENS.indexOf(id) !== -1));
        const viewsReady = needsViews
            ? ApiClient.getUserViews({ includeHidden: true }, userId).then(result => result.Items || []).catch(() => [])
            : Promise.resolve([]);
        const resolveViewTokens = (ids, views) => (ids || []).map(id => {
            if (VIEW_TOKENS.indexOf(id) === -1) {
                return id;
            }
            const view = views.find(v => (v.CollectionType || '').toLowerCase() === id);
            return view ? view.Id : null;
        }).filter(Boolean);

        Promise.all([ApiClient.getUser(userId), viewsReady]).then(([user, views]) => {
            const myMediaExcludes = resolveViewTokens(config.MyMediaExcludes, views);
            const orderedViews = resolveViewTokens(config.OrderedViews, views);
            const userConfig = user.Configuration || {};
            let changed = false;

            if (hasAudioLanguage && userConfig.AudioLanguagePreference !== config.ForceAudioLanguagePreference) {
                userConfig.AudioLanguagePreference = config.ForceAudioLanguagePreference;
                changed = true;
            }
            if (hasSubtitleLanguage && userConfig.SubtitleLanguagePreference !== config.ForceSubtitleLanguagePreference) {
                userConfig.SubtitleLanguagePreference = config.ForceSubtitleLanguagePreference;
                changed = true;
            }
            if (hasSubtitleMode && userConfig.SubtitleMode !== config.ForceSubtitleMode) {
                userConfig.SubtitleMode = config.ForceSubtitleMode;
                changed = true;
            }
            if (hasPlayDefaultAudioTrack && userConfig.PlayDefaultAudioTrack !== config.ForcePlayDefaultAudioTrack) {
                userConfig.PlayDefaultAudioTrack = config.ForcePlayDefaultAudioTrack;
                changed = true;
            }
            if (hasRememberAudioSelections && userConfig.RememberAudioSelections !== config.ForceRememberAudioSelections) {
                userConfig.RememberAudioSelections = config.ForceRememberAudioSelections;
                changed = true;
            }
            if (hasRememberSubtitleSelections && userConfig.RememberSubtitleSelections !== config.ForceRememberSubtitleSelections) {
                userConfig.RememberSubtitleSelections = config.ForceRememberSubtitleSelections;
                changed = true;
            }
            if (hasEnableNextEpisodeAutoPlay && userConfig.EnableNextEpisodeAutoPlay !== config.ForceEnableNextEpisodeAutoPlay) {
                userConfig.EnableNextEpisodeAutoPlay = config.ForceEnableNextEpisodeAutoPlay;
                changed = true;
            }
            if (hasHidePlayedInLatest && userConfig.HidePlayedInLatest !== config.ForceHidePlayedInLatest) {
                userConfig.HidePlayedInLatest = config.ForceHidePlayedInLatest;
                changed = true;
            }
            if (hasDisplayMissingEpisodes && userConfig.DisplayMissingEpisodes !== config.ForceDisplayMissingEpisodes) {
                userConfig.DisplayMissingEpisodes = config.ForceDisplayMissingEpisodes;
                changed = true;
            }
            if (hasEnableLocalPassword && userConfig.EnableLocalPassword !== config.ForceEnableLocalPassword) {
                userConfig.EnableLocalPassword = config.ForceEnableLocalPassword;
                changed = true;
            }
            if (hasLatestItemsExcludes && JSON.stringify(userConfig.LatestItemsExcludes || []) !== JSON.stringify(config.LatestItemsExcludes || [])) {
                userConfig.LatestItemsExcludes = config.LatestItemsExcludes || [];
                changed = true;
            }
            if (hasMyMediaExcludes && JSON.stringify(userConfig.MyMediaExcludes || []) !== JSON.stringify(myMediaExcludes)) {
                userConfig.MyMediaExcludes = myMediaExcludes;
                changed = true;
            }
            if (hasOrderedViews && JSON.stringify(userConfig.OrderedViews || []) !== JSON.stringify(orderedViews)) {
                userConfig.OrderedViews = orderedViews;
                changed = true;
            }
            if (hasGroupedFolders && JSON.stringify(userConfig.GroupedFolders || []) !== JSON.stringify(config.GroupedFolders || [])) {
                userConfig.GroupedFolders = config.GroupedFolders || [];
                changed = true;
            }

            if (!changed) {
                return;
            }

            return ApiClient.updateUserConfiguration(userId, userConfig).then(() => {
                console.log('[JellyTweaks] Applied forced user configuration defaults.');
            });
        }).catch(error => {
            console.error('[JellyTweaks] Failed to apply forced user configuration:', error);
        });
    }

    // Sort storage differs by jellyfin-web app: Jellyfin 12's "modern" client keeps it in
    // localStorage (key `${LibraryTab} - ${libraryId}`, SortBy as an array), while the
    // legacy (10.11) client stores it server-side in "usersettings" DisplayPreferences
    // (key `${libraryId}-${viewSuffix}`, SortBy as a comma-joined string). Both writes run
    // unconditionally; the one the current client doesn't use is a harmless no-op.
    const DISPLAY_PREFERENCES_ID = 'usersettings';
    const DISPLAY_PREFERENCES_CLIENT = 'emby';

    // Maps a stored ViewSuffix (legacy naming) to its Jellyfin 12 LibraryTab value.
    const VIEW_SUFFIX_TO_V12_TAB = {
        movies: 'movies',
        moviecollections: 'collections',
        series: 'series',
        musicalbums: 'albums',
        songs: 'songs'
    };

    // The only 5 real "guide-indicator-*" DisplayPreferences keys. The guide's separate
    // "categories" filter (movies/kids/news/sports) is not one of these keys.
    const GUIDE_INDICATOR_TYPES = ['hd', 'live', 'new', 'premiere', 'repeat'];
    const GUIDE_INDICATOR_CONFIG_FIELDS = {
        hd: 'GuideIndicatorHd',
        live: 'GuideIndicatorLive',
        new: 'GuideIndicatorNew',
        premiere: 'GuideIndicatorPremiere',
        repeat: 'GuideIndicatorRepeat'
    };

    function applyForcedDisplayPreferences(userId, config) {
        console.log('[JellyTweaks:sort] Raw LibrarySortOverrides from config:', config.LibrarySortOverrides);

        const overrides = (config.LibrarySortOverrides || []).filter(o => o.SortBy || o.SortOrder);
        console.log('[JellyTweaks:sort] Overrides after filtering out empty entries:', overrides);

        // v12's "modern" client keeps sort in localStorage; unrelated to the legacy
        // DisplayPreferences fetch/write below, so it can run independently.
        applyForcedSortToV12LocalStorage(overrides);

        // These all live in the same "usersettings" DisplayPreferences document, so they're
        // combined into one fetch-modify-write to avoid two concurrent writes clobbering
        // each other.
        const guideIndicatorOverrides = {};
        GUIDE_INDICATOR_TYPES.forEach(function (type) {
            const value = config[GUIDE_INDICATOR_CONFIG_FIELDS[type]];
            if (value != null) {
                guideIndicatorOverrides[type] = value;
            }
        });

        // homesection0..9, keyed by slot index; empty entries are "don't manage".
        const homeSectionOverrides = {};
        (config.HomeSections || []).forEach(function (value, index) {
            if (value) {
                homeSectionOverrides[index] = value;
            }
        });

        // landing-{LibraryId}, one entry per configured library.
        const landingScreenOverrides = {};
        (config.LandingScreens || []).forEach(function (override) {
            if (override.LibraryId && override.Value) {
                landingScreenOverrides[override.LibraryId] = override.Value;
                // Jellyfin 12 Web reads the landing tab from per-user browser storage
                // (userSettings.get('landing-' + id, false)); legacy reads the document below.
                setStorageItem(userId, 'landing-' + override.LibraryId, override.Value);
            }
        });

        const documentFields = {
            useEpisodeImagesInNextUpAndResume: config.ForceEnableEpisodeImagesInNextUp,
            skipBackLength: config.ForceSkipBackLength,
            skipForwardLength: config.ForceSkipForwardLength,
            dashboardTheme: config.ForceDashboardTheme,
            guideColorCodedBackgrounds: config.ForceGuideColorCodedBackgrounds,
            liveTvFavoriteChannelsAtTop: config.ForceLiveTvFavoriteChannelsAtTop,
            liveTvChannelOrder: config.ForceLiveTvChannelOrder,
            guideIndicators: guideIndicatorOverrides,
            homeSections: homeSectionOverrides,
            landingScreens: landingScreenOverrides
        };

        const hasAnyDocumentField = documentFields.useEpisodeImagesInNextUpAndResume != null ||
            documentFields.skipBackLength != null ||
            documentFields.skipForwardLength != null ||
            !!documentFields.dashboardTheme ||
            documentFields.guideColorCodedBackgrounds != null ||
            documentFields.liveTvFavoriteChannelsAtTop != null ||
            !!documentFields.liveTvChannelOrder ||
            Object.keys(guideIndicatorOverrides).length > 0 ||
            Object.keys(homeSectionOverrides).length > 0 ||
            Object.keys(landingScreenOverrides).length > 0;

        if (overrides.length === 0 && !hasAnyDocumentField) {
            console.log('[JellyTweaks:sort] Nothing to do for legacy DisplayPreferences: no sort overrides or other DisplayPreferences-backed settings are configured.');
            return;
        }

        applyForcedDisplayPreferencesDocument(userId, overrides, documentFields);
    }

    function applyForcedSortToV12LocalStorage(overrides) {
        overrides.forEach(override => {
            const tab = VIEW_SUFFIX_TO_V12_TAB[override.ViewSuffix];
            if (!tab) {
                console.warn('[JellyTweaks:sort] No v12 tab mapping for ViewSuffix "' + override.ViewSuffix + '", skipping localStorage write for this override.', override);
                return;
            }

            const key = `${tab} - ${override.LibraryId}`;
            const existingRaw = localStorage.getItem(key);
            console.log('[JellyTweaks:sort] v12 localStorage key "' + key + '", existing value:', existingRaw);

            let existing = null;
            try {
                existing = existingRaw ? JSON.parse(existingRaw) : null;
            } catch (e) {
                console.warn('[JellyTweaks:sort] Existing value for "' + key + '" was not valid JSON, discarding it:', existingRaw, e);
                existing = null;
            }

            // No prior entry: seed full defaults so the view never gets a partial settings object.
            const desired = existing || {
                ShowTitle: true,
                ShowYear: true,
                ViewMode: tab === 'songs' ? 'list' : 'grid',
                ImageType: 'Primary',
                CardLayout: false,
                StartIndex: 0
            };

            if (override.SortBy) {
                desired.SortBy = override.SortBy.split(',');
            }
            if (override.SortOrder) {
                desired.SortOrder = override.SortOrder;
            }

            const desiredRaw = JSON.stringify(desired);
            if (desiredRaw === existingRaw) {
                console.log('[JellyTweaks:sort] "' + key + '" already matches the desired value, no write needed.');
                return;
            }

            localStorage.setItem(key, desiredRaw);
            const readBack = localStorage.getItem(key);
            console.log('[JellyTweaks:sort] Wrote "' + key + '":', desiredRaw, 'read back:', readBack, readBack === desiredRaw ? '(confirmed)' : '(write did not stick)');
        });
    }

    // Writes a single CustomPrefs[key] entry if it differs from what's already there.
    // Returns true if a write was staged (i.e. prefs.CustomPrefs was mutated).
    function stageCustomPref(prefs, key, desiredRaw) {
        const existingRaw = prefs.CustomPrefs[key];
        console.log('[JellyTweaks:sort] Legacy CustomPrefs key "' + key + '", existing:', existingRaw, 'desired:', desiredRaw);
        if (desiredRaw === existingRaw) {
            return false;
        }
        prefs.CustomPrefs[key] = desiredRaw;
        return true;
    }

    function applyForcedDisplayPreferencesDocument(userId, overrides, documentFields) {
        ApiClient.getDisplayPreferences(DISPLAY_PREFERENCES_ID, userId, DISPLAY_PREFERENCES_CLIENT).then(prefs => {
            console.log('[JellyTweaks:sort] Fetched legacy DisplayPreferences ("' + DISPLAY_PREFERENCES_ID + '"):', prefs);
            prefs.CustomPrefs = prefs.CustomPrefs || {};
            let changed = false;

            overrides.forEach(override => {
                const key = `${override.LibraryId}-${override.ViewSuffix}`;
                const existingRaw = prefs.CustomPrefs[key];
                let existing = {};
                try {
                    existing = existingRaw ? JSON.parse(existingRaw) : {};
                } catch (e) {
                    existing = {};
                }

                const desired = Object.assign({}, existing);
                if (override.SortBy) {
                    desired.SortBy = override.SortBy;
                }
                if (override.SortOrder) {
                    desired.SortOrder = override.SortOrder;
                }

                if (stageCustomPref(prefs, key, JSON.stringify(desired))) {
                    changed = true;
                }
            });

            // Booleans and numbers are stored as their raw .toString() form, matching how
            // userSettings.set() writes them.
            if (documentFields.useEpisodeImagesInNextUpAndResume != null && stageCustomPref(prefs, 'useEpisodeImagesInNextUpAndResume', String(documentFields.useEpisodeImagesInNextUpAndResume))) {
                changed = true;
            }
            if (documentFields.skipBackLength != null && stageCustomPref(prefs, 'skipBackLength', String(documentFields.skipBackLength))) {
                changed = true;
            }
            if (documentFields.skipForwardLength != null && stageCustomPref(prefs, 'skipForwardLength', String(documentFields.skipForwardLength))) {
                changed = true;
            }
            if (documentFields.dashboardTheme && stageCustomPref(prefs, 'dashboardTheme', documentFields.dashboardTheme)) {
                changed = true;
            }
            if (documentFields.guideColorCodedBackgrounds != null && stageCustomPref(prefs, 'guide-colorcodedbackgrounds', String(documentFields.guideColorCodedBackgrounds))) {
                changed = true;
            }
            if (documentFields.liveTvFavoriteChannelsAtTop != null && stageCustomPref(prefs, 'livetv-favoritechannelsattop', String(documentFields.liveTvFavoriteChannelsAtTop))) {
                changed = true;
            }
            if (documentFields.liveTvChannelOrder && stageCustomPref(prefs, 'livetv-channelorder', documentFields.liveTvChannelOrder)) {
                changed = true;
            }
            Object.keys(documentFields.guideIndicators || {}).forEach(function (type) {
                if (stageCustomPref(prefs, 'guide-indicator-' + type, String(documentFields.guideIndicators[type]))) {
                    changed = true;
                }
            });
            Object.keys(documentFields.homeSections || {}).forEach(function (index) {
                if (stageCustomPref(prefs, 'homesection' + index, documentFields.homeSections[index])) {
                    changed = true;
                }
            });
            Object.keys(documentFields.landingScreens || {}).forEach(function (libraryId) {
                if (stageCustomPref(prefs, 'landing-' + libraryId, documentFields.landingScreens[libraryId])) {
                    changed = true;
                }
            });

            if (!changed) {
                console.log('[JellyTweaks:sort] Legacy DisplayPreferences already match, no update sent.');
                return;
            }

            return ApiClient.updateDisplayPreferences(DISPLAY_PREFERENCES_ID, prefs, userId, DISPLAY_PREFERENCES_CLIENT).then(() => {
                console.log('[JellyTweaks:sort] Applied forced sort/display settings to legacy user display preferences.');
            });
        }).catch(error => {
            console.error('[JellyTweaks:sort] Failed to apply forced sort/display settings (legacy DisplayPreferences path):', error);
        });
    }

    // ===================== Settings locks =====================
    // Turns the user's own settings pages into a second Jellyfin Tweaks config page.
    // Forced controls are locked so users see why a change doesn't stick; admins can
    // force any supported setting, change a forced value or stop forcing it right there. Each rule names the forced setting and the control(s) it
    // maps to: legacy pages (10.11, and the Jellyfin 12 pages still on the legacy
    // templates) by id/class, the React display page by the `name` MUI puts on the
    // native input.

    const CONFIG_PAGE_HREF = '#/configurationpage?name=' + encodeURIComponent('Jellyfin Tweaks');
    const LOCK_CONTAINERS = '.selectContainer, .inputContainer, .checkboxContainer, .sliderContainer-settings, .MuiFormControl-root';

    function isSet(value) {
        return value != null && value !== '';
    }

    // See runTweaks: 'auto' is a UI placeholder, never a forced locale.
    function isLocaleSet(value) {
        return isSet(value) && value !== 'auto';
    }

    function bitrateOverrideSet(config, mediaType, inNetwork) {
        return (config.BitrateOverrides || []).some(function (o) {
            return o.MediaType === mediaType && !!o.InNetwork === inNetwork &&
                (o.AutoDetect != null || o.MaxBitrate != null);
        });
    }

    // Every setting below can be forced, changed or released by an admin right where it
    // lives. A rule's isForced(config, el) reads the plugin configuration, which this
    // script replaces with the saved copy after every save, so the page always reflects
    // what's stored. An edit spec's apply() writes the control's value into the plugin
    // configuration it's handed and returns { released: true } when that value means
    // "don't manage"; unforce() switches management off. apply() throws a jtUserError
    // for a value the plugin can't express.

    function jtUserError(message) {
        const error = new Error(message);
        error.jtUserMessage = message;
        return error;
    }

    function readControlValue(control) {
        return control.type === 'checkbox' || control.type === 'radio' ? control.checked : control.value;
    }

    function toConfigValue(kind, raw) {
        switch (kind) {
            case 'bool':
                return !!raw;
            case 'boolInverted':
                return !raw;
            case 'int': {
                const parsed = parseInt(raw, 10);
                return isNaN(parsed) ? null : parsed;
            }
            case 'locale':
                // The Jellyfin 12 display page's MUI selects use 'auto' for "Auto"; it
                // saves that as '' (normalizeValue), and so must we.
                return raw == null || raw === 'auto' ? '' : String(raw);
            default:
                return raw == null ? '' : String(raw);
        }
    }

    // These are plain (non-nullable) values in PluginConfiguration, so they're always
    // forced and can't be switched off from here.
    const ALWAYS_FORCED_FIELDS = ['DefaultLibraryPageSize', 'MaxVideoWidth', 'LimitSupportedVideoResolution'];

    function fieldEdit(field, kind, index) {
        return {
            apply: function (pc, ctx) {
                const value = toConfigValue(kind, readControlValue(ctx.control));
                if (index != null) {
                    const list = (pc[field] || []).slice();
                    while (list.length <= index) {
                        list.push('');
                    }
                    list[index] = value == null ? '' : value;
                    pc[field] = list;
                } else {
                    pc[field] = value;
                }
                return { released: value === '' || value == null };
            },
            unforce: ALWAYS_FORCED_FIELDS.indexOf(field) !== -1 ? null : function (pc) {
                if (index != null) {
                    const list = (pc[field] || []).slice();
                    list[index] = '';
                    pc[field] = list;
                } else {
                    pc[field] = kind === 'string' || kind === 'locale' ? '' : null;
                }
            }
        };
    }

    function displayModeField() {
        return isMobileDevice() ? 'MobileDisplayMode' : 'DesktopDisplayMode';
    }

    // jellyfin-web layout value -> plugin DesktopDisplayMode/MobileDisplayMode value.
    const displayModeEdit = {
        apply: function (pc, ctx) {
            const mobile = isMobileDevice();
            const value = ctx.control.value;
            let mapped;
            if (value === '' || value === 'auto') {
                mapped = 'auto';
            } else if (value === 'tv' || value === 'experimental' || value === 'modern') {
                mapped = value;
            } else if (value === (mobile ? 'mobile-legacy' : 'desktop-legacy')) {
                mapped = 'legacy';
            } else if (value === 'desktop-legacy' || value === 'mobile-legacy') {
                throw jtUserError('From this ' + (mobile ? 'mobile' : 'desktop') + ' device you can only force the ' +
                    (mobile ? 'Mobile' : 'Desktop') + ' layout. Use the plugin settings for the other one.');
            } else {
                throw jtUserError('Jellyfin Tweaks can\'t force this layout. Pick Auto, TV or Experimental, or use the plugin settings.');
            }
            pc[displayModeField()] = mapped;
            return {};
        },
        unforce: function (pc) {
            pc[displayModeField()] = '';
        }
    };

    // The quality select's '' is jellyfin-web's "Auto" (auto-detect bitrate).
    function bitrateEdit(mediaType, inNetwork) {
        const matches = function (o) {
            return o.MediaType === mediaType && !!o.InNetwork === inNetwork;
        };
        return {
            apply: function (pc, ctx) {
                const list = (pc.BitrateOverrides || []).slice();
                let entry = list.find(matches);
                if (!entry) {
                    entry = { MediaType: mediaType, InNetwork: inNetwork, AutoDetect: null, MaxBitrate: null };
                    list.push(entry);
                }
                const value = ctx.control.value;
                if (value === '') {
                    entry.AutoDetect = true;
                } else {
                    entry.AutoDetect = false;
                    entry.MaxBitrate = parseInt(value, 10);
                }
                pc.BitrateOverrides = list;
                return {};
            },
            unforce: function (pc) {
                pc.BitrateOverrides = (pc.BitrateOverrides || []).filter(function (o) {
                    return !matches(o);
                });
            }
        };
    }

    function disableSubtitleAppearance(pc) {
        pc.SubtitleAppearance = Object.assign({}, pc.SubtitleAppearance || {}, { Enabled: false });
    }

    const subtitleAppearanceEdit = {
        apply: function (pc, ctx) {
            const q = function (selector) {
                return ctx.container.querySelector(selector);
            };
            const value = function (selector) {
                const el = q(selector);
                return el ? el.value : null;
            };
            const textColorSelect = q('#selectTextColor');
            const useSelect = textColorSelect && !textColorSelect.closest('.hide');
            const aspect = document.querySelector('#selectBitmapSubtitleAspectMode');
            const appearance = Object.assign({}, pc.SubtitleAppearance || {});
            appearance.Enabled = true;
            appearance.SubtitleStyling = value('#selectSubtitleStyling');
            appearance.TextSize = value('#selectTextSize');
            appearance.TextWeight = value('#selectTextWeight');
            appearance.Font = value('#selectFont');
            appearance.DropShadow = value('#selectDropShadow');
            appearance.TextBackground = value('#inputTextBackground');
            appearance.TextColor = useSelect ? textColorSelect.value : value('#inputTextColor');
            const position = parseInt(value('#sliderVerticalPosition'), 10);
            appearance.VerticalPosition = isNaN(position) ? null : position;
            if (aspect && !appearance.AspectMode) {
                appearance.AspectMode = aspect.value;
            }
            pc.SubtitleAppearance = appearance;
            return {};
        },
        unforce: disableSubtitleAppearance
    };

    // Aspect mode is part of the same appearance override, so forcing it forces the
    // whole appearance section with what's on screen.
    const subtitleAspectModeEdit = {
        apply: function (pc, ctx) {
            const section = document.querySelector('.subtitleAppearanceSection');
            if (section && !(pc.SubtitleAppearance && pc.SubtitleAppearance.Enabled)) {
                subtitleAppearanceEdit.apply(pc, { container: section });
            }
            pc.SubtitleAppearance = Object.assign({}, pc.SubtitleAppearance || {}, { Enabled: true, AspectMode: ctx.control.value });
            return {};
        },
        unforce: disableSubtitleAppearance
    };

    function landingLibraryId(el) {
        return el.getAttribute('data-folderid');
    }

    const landingEdit = {
        apply: function (pc, ctx) {
            const libraryId = landingLibraryId(ctx.control);
            const value = ctx.control.value;
            const list = (pc.LandingScreens || []).filter(function (o) {
                return o.LibraryId !== libraryId;
            });
            // '' is the library type's own default tab, which the plugin stores but
            // doesn't push, the same as the plugin settings page.
            list.push({ LibraryId: libraryId, Value: value });
            pc.LandingScreens = list;
            return { released: value === '' };
        },
        unforce: function (pc, ctx) {
            const libraryId = landingLibraryId(ctx.control);
            pc.LandingScreens = (pc.LandingScreens || []).filter(function (o) {
                return o.LibraryId !== libraryId;
            });
        }
    };

    // Playlists and Live TV views have per-user GUIDs; the plugin stores them as tokens.
    const VIEW_TOKEN_TYPES = ['playlists', 'livetv'];

    function toViewToken(id, views) {
        const view = views.find(function (v) {
            return v.Id === id;
        });
        const type = view && (view.CollectionType || '').toLowerCase();
        return type && VIEW_TOKEN_TYPES.indexOf(type) !== -1 ? type : id;
    }

    const orderedViewsEdit = {
        apply: function (pc, ctx) {
            const ids = Array.prototype.map.call(ctx.container.querySelectorAll('.viewItem'), function (item) {
                return item.getAttribute('data-viewid');
            });
            return ctx.getViews().then(function (views) {
                pc.ManageOrderedViews = true;
                pc.OrderedViews = ids.map(function (id) {
                    return toViewToken(id, views);
                });
                return {};
            });
        },
        unforce: function (pc) {
            pc.ManageOrderedViews = false;
        }
    };

    const groupedFoldersEdit = {
        apply: function (pc, ctx) {
            pc.ManageGroupedFolders = true;
            pc.GroupedFolders = Array.prototype.filter.call(ctx.container.querySelectorAll('.chkGroupFolder'), function (chk) {
                return chk.checked;
            }).map(function (chk) {
                return chk.getAttribute('data-folderid');
            });
            return {};
        },
        unforce: function (pc) {
            pc.ManageGroupedFolders = false;
        }
    };

    // The "Display in…" checkboxes for every library on the page: checked means not
    // excluded. Libraries this admin can't see keep whatever the plugin already had.
    function libraryExcludeEdit(field, manageField, checkboxSelector, useTokens) {
        return {
            apply: function (pc) {
                const checkboxes = Array.prototype.slice.call(document.querySelectorAll(checkboxSelector));
                return (useTokens ? state.getViews() : Promise.resolve([])).then(function (views) {
                    let list = pc[manageField] ? (pc[field] || []).slice() : [];
                    checkboxes.forEach(function (chk) {
                        const id = chk.getAttribute('data-folderid');
                        const stored = useTokens ? toViewToken(id, views) : id;
                        list = list.filter(function (entry) {
                            return entry !== id && entry !== stored;
                        });
                        if (!chk.checked) {
                            list.push(stored);
                        }
                    });
                    pc[manageField] = true;
                    pc[field] = list;
                    return {};
                });
            },
            unforce: function (pc) {
                pc[manageField] = false;
            }
        };
    }

    const channelOrderEdit = {
        apply: function (pc, ctx) {
            const form = ctx.control.form || document;
            const checked = form.querySelector('.chkSortOrder:checked');
            pc.ForceLiveTvChannelOrder = checked ? checked.value : 'Number';
            return {};
        },
        unforce: function (pc) {
            pc.ForceLiveTvChannelOrder = '';
        }
    };

    function getLockRules() {
        const rules = [];
        // mode: 'field' (one control), 'group' (a whole list or section) or 'inline'
        // (one checkbox/radio inside a list, marked with a small icon).
        const add = function (selector, mode, isForced, edit) {
            rules.push({ selector: selector, mode: mode, isForced: isForced, edit: edit });
        };
        // A plain field: forced when the config value is set, edited as `kind`.
        const field = function (name, selector, kind) {
            add(selector, 'field', function (cfg) {
                if (kind === 'locale') {
                    return isLocaleSet(cfg[name]);
                }
                return kind === 'string' ? isSet(cfg[name]) : cfg[name] != null;
            }, fieldEdit(name, kind));
        };

        // Display
        field('ForceLanguage', '#selectLanguage, input[name="language"]', 'locale');
        field('ForceDateTimeLocale', '.selectDateTimeLocale, input[name="dateTimeLocale"]', 'locale');
        // A desktop/mobile layout forced onto a TV breaks its remote navigation, and the
        // plugin skips it there, so TVs don't offer it either.
        if (!isTvDevice()) {
            add('.selectLayout, input[name="layout"]', 'field', function (cfg) {
                return !!cfg[displayModeField()];
            }, displayModeEdit);
        }
        field('ForceAppTheme', '#selectTheme, input[name="theme"]', 'string');
        field('ForceDashboardTheme', '#selectDashboardTheme, input[name="dashboardTheme"]', 'string');
        field('ForceDisableCustomCss', '#chkDisableCustomCss, input[name="disableCustomCss"]', 'bool');
        field('ForceCustomCss', '#txtLocalCustomCss, textarea[name="customCss"]', 'string');
        field('ForceScreensaver', '.selectScreensaver, input[name="screensaver"]', 'string');
        field('ForceScreensaverTime', '#txtScreensaverTime, input[name="screensaverTime"]', 'int');
        field('ForceBackdropScreensaverInterval', '#txtBackdropScreensaverInterval, input[name="backdropScreensaverInterval"], input[name="screensaverInterval"]', 'int');
        field('ForceSlideshowInterval', '#txtSlideshowInterval, input[name="slideshowInterval"]', 'int');
        field('ForceEnableFastFadein', '#chkFadein, input[name="enableFasterAnimation"]', 'bool');
        field('ForceEnableBlurhash', '#chkBlurhash, input[name="enableBlurHash"]', 'bool');
        field('DefaultLibraryPageSize', '#txtLibraryPageSize, input[name="libraryPageSize"]', 'int');
        field('EnableBackdropsByDefault', '#chkBackdrops, input[name="enableLibraryBackdrops"]', 'bool');
        field('ForceEnableThemeMusic', '#chkThemeSong, input[name="enableLibraryThemeSongs"]', 'bool');
        field('ForceEnableThemeVideos', '#chkThemeVideo, input[name="enableLibraryThemeVideos"]', 'bool');
        field('ForceDisplayMissingEpisodes', '.chkDisplayMissingEpisodes, input[name="displayMissingEpisodes"]', 'bool');
        field('MaxDaysNextUp', '#txtMaxDaysForNextUp, input[name="maxDaysForNextUp"]', 'int');
        field('ForceEnableRewatchingInNextUp', '#chkRewatchingNextUp, input[name="enableRewatchingInNextUp"]', 'bool');
        field('ForceEnableEpisodeImagesInNextUp', '#chkUseEpisodeImagesInNextUp, input[name="episodeImagesInNextUp"]', 'bool');
        field('EnableDetailsBannerByDefault', '#chkDetailsBanner, input[name="enableItemDetailsBanner"]', 'bool');

        // Home
        field('ForceHidePlayedInLatest', '.chkHidePlayedFromLatest', 'bool');
        for (let i = 0; i < 10; i++) {
            add('#selectHomeSection' + (i + 1), 'field', function (cfg) {
                return !!(cfg.HomeSections || [])[i];
            }, fieldEdit('HomeSections', 'string', i));
        }
        add('.viewOrderList', 'group', function (cfg) {
            return !!cfg.ManageOrderedViews;
        }, orderedViewsEdit);
        add('.folderGroupList', 'group', function (cfg) {
            return !!cfg.ManageGroupedFolders;
        }, groupedFoldersEdit);
        add('.chkIncludeInMyMedia', 'inline', function (cfg) {
            return !!cfg.ManageMyMediaExcludes;
        }, libraryExcludeEdit('MyMediaExcludes', 'ManageMyMediaExcludes', '.chkIncludeInMyMedia', true));
        add('.chkIncludeInLatest', 'inline', function (cfg) {
            return !!cfg.ManageLatestItemsExcludes;
        }, libraryExcludeEdit('LatestItemsExcludes', 'ManageLatestItemsExcludes', '.chkIncludeInLatest', false));
        // Matches the plugin's apply rule: an entry with an empty Value isn't pushed.
        add('.selectLanding', 'field', function (cfg, el) {
            const id = landingLibraryId(el);
            return (cfg.LandingScreens || []).some(function (o) {
                return o.LibraryId === id && !!o.Value;
            });
        }, landingEdit);

        // Playback
        field('ForceAllowedAudioChannels', '#selectAllowedAudioChannels', 'string');
        field('ForceAudioLanguagePreference', '#selectAudioLanguage', 'string');
        field('ForcePlayDefaultAudioTrack', '.chkPlayDefaultAudioTrack', 'bool');
        field('ForceDisableVbrAudio', '.chkDisableVbrAudioEncoding', 'bool');
        [['Video', true, '.selectVideoInNetworkQuality'], ['Video', false, '.selectVideoInternetQuality'], ['Audio', false, '.selectMusicInternetQuality']].forEach(function (b) {
            add(b[2], 'field', function (cfg) {
                return bitrateOverrideSet(cfg, b[0], b[1]);
            }, bitrateEdit(b[0], b[1]));
        });
        field('ForceMaxChromecastBitrate', '.selectChromecastVideoQuality', 'int');
        field('MaxVideoWidth', '.selectMaxVideoWidth', 'int');
        field('LimitSupportedVideoResolution', '.chkLimitSupportedVideoResolution', 'bool');
        field('ForcePreferFmp4HlsContainer', '.chkPreferFmp4HlsContainer', 'bool');
        field('ForceEnableCinemaMode', '.chkEnableCinemaMode', 'bool');
        field('ForceEnableNextEpisodeAutoPlay', '.chkEpisodeAutoPlay', 'bool');
        field('ForceStillWatchingPrompt', '.selectStillWatchingOption', 'string');
        field('ForceRememberAudioSelections', '.chkRememberAudioSelections', 'bool');
        field('ForceRememberSubtitleSelections', '.chkRememberSubtitleSelections', 'bool');
        field('ForceDisableNextVideoInfo', '.chkEnableNextVideoOverlay', 'boolInverted');
        field('ForceEnableSystemExternalPlayers', '.chkExternalVideoPlayer', 'bool');
        field('ForceSkipForwardLength', '.selectSkipForwardLength', 'int');
        field('ForceSkipBackLength', '.selectSkipBackLength', 'int');
        ['Intro', 'Preview', 'Recap', 'Commercial', 'Outro'].forEach(function (type) {
            field('ForceSegmentAction' + type, '#segmentTypeAction__' + type, 'string');
        });
        field('ForceEnableDts', '.chkEnableDts', 'bool');
        field('ForceEnableTrueHd', '.chkEnableTrueHd', 'bool');
        field('ForceEnableHi10p', '.chkEnableHi10p', 'bool');
        field('ForceLimitSegmentLength', '.chkLimitSegmentLength', 'bool');
        field('ForcePreferredTranscodeVideoCodec', '#selectPreferredTranscodeVideoCodec', 'string');
        field('ForcePreferredTranscodeVideoAudioCodec', '#selectPreferredTranscodeVideoAudioCodec', 'string');
        field('ForceSelectAudioNormalization', '#selectAudioNormalization', 'string');
        field('ForceAlwaysRemuxFlac', '.chkAlwaysRemuxFlac', 'bool');
        field('ForceAlwaysRemuxMp3', '.chkAlwaysRemuxMp3', 'bool');

        // Subtitles. The appearance override rewrites the whole stored blob, so the whole
        // appearance section is forced once it's enabled, not just the fields it sets.
        field('ForceSubtitleLanguagePreference', '#selectSubtitleLanguage', 'string');
        field('ForceSubtitleMode', '#selectSubtitlePlaybackMode', 'string');
        field('ForceSubtitleBurnInMode', '#selectSubtitleBurnIn', 'string');
        field('ForceEnablePgsSubtitleRendering', '#chkSubtitleRenderPgs', 'bool');
        field('ForceAlwaysBurnInSubtitleWhenTranscoding', '#chkAlwaysBurnInSubtitleWhenTranscoding', 'bool');
        const appearanceEnabled = function (cfg) {
            return !!(cfg.SubtitleAppearance && cfg.SubtitleAppearance.Enabled);
        };
        add('.subtitleAppearanceSection', 'group', appearanceEnabled, subtitleAppearanceEdit);
        add('#selectBitmapSubtitleAspectMode', 'field', appearanceEnabled, subtitleAspectModeEdit);

        // Controls
        field('ForceEnableGamepad', '.chkEnableGamepad', 'bool');
        field('ForceEnableSmoothScroll', '.chkSmoothScroll', 'bool');

        // Sign-in ("Remember me" on the login page)
        field('ForceEnableAutoLogin', '.chkRememberLogin', 'bool');

        // Live TV guide settings dialog
        field('ForceGuideColorCodedBackgrounds', '.chkColorCodedBackgrounds', 'bool');
        field('ForceLiveTvFavoriteChannelsAtTop', '.chkFavoriteChannelsAtTop', 'bool');
        add('.chkSortOrder', 'inline', function (cfg) {
            return isSet(cfg.ForceLiveTvChannelOrder);
        }, channelOrderEdit);
        Object.keys(GUIDE_INDICATOR_CONFIG_FIELDS).forEach(function (type) {
            const name = GUIDE_INDICATOR_CONFIG_FIELDS[type];
            add('.chkIndicator[data-type="' + type + '"]', 'inline', function (cfg) {
                return cfg[name] != null;
            }, fieldEdit(name, 'bool'));
        });

        return rules;
    }

    function injectLockStyles() {
        if (document.getElementById('jtLockStyles')) {
            return;
        }
        const style = document.createElement('style');
        style.id = 'jtLockStyles';
        style.textContent = [
            '.jtDimmed { opacity: .45; }',
            '.jtDimmed, .jtDimmed * { cursor: not-allowed !important; pointer-events: none; }',
            '.jtLockNote { display: flex; flex-wrap: wrap; align-items: center; gap: .45em; margin: .5em 0; padding: .45em .75em;',
            '  border-radius: .5em; font-size: .9em; line-height: 1.3; width: fit-content; max-width: 100%;',
            '  background: rgba(128, 128, 128, .16); border: 1px solid rgba(128, 128, 128, .4); }',
            '.jtLockNote, .jtLockNote *, .jtLockInlineNote, .jtLockInlineNote * { cursor: default !important; pointer-events: auto; }',
            '.jtIcon { width: 1.15em; height: 1.15em; flex: none; display: inline-block; vertical-align: middle; }',
            '.jtLockNote a { margin-inline-start: .25em; color: inherit; font-weight: 600; text-decoration: underline; cursor: pointer !important; }',
            '.jtLockButton { font: inherit; font-weight: 600; color: inherit; cursor: pointer !important; padding: .2em .8em;',
            '  border-radius: .35em; border: 1px solid rgba(128, 128, 128, .55); background: rgba(128, 128, 128, .22); }',
            '.jtLockButton:hover { background: rgba(128, 128, 128, .38); }',
            '.jtLockButton:disabled { opacity: .5; }',
            '.jtLockButtonQuiet { border-color: transparent; background: none; font-weight: 400; text-decoration: underline; }',
            '.jtForceNote { display: flex; align-items: center; gap: .3em; margin: .35em 0; font-size: .82em; }',
            '.jtForceNote > :not(.jtForceButton) { opacity: .6; }',
            '.jtForceLink { color: inherit; text-decoration: underline; }',
            '.jtForceButton .jtIcon { width: 1em; height: 1em; }',
            '.jtForceLink:hover, .jtForceLink:focus-visible { opacity: 1; }',
            '.jtForceButton { font: inherit; color: inherit; opacity: .6; background: none; border: 0; padding: .15em 0;',
            '  display: inline-flex; align-items: center; gap: .3em; cursor: pointer !important; }',
            '.jtForceButton:hover, .jtForceButton:focus-visible { opacity: 1; text-decoration: underline; }',
            '.jtLockInlineNote { display: inline-flex; align-items: center; gap: .35em; margin-inline-start: .5em; vertical-align: middle; font-size: .85em; }',
            '.jtLockInlineNote .jtIcon { width: 1.2em; height: 1.2em; }',
            '.jtLockInlineNote .jtLockButton { padding: .1em .55em; }',
            '.jtLockIconButton { font: inherit; color: inherit; background: none; border: 0; padding: .1em; cursor: pointer !important; display: inline-flex; }',
            '.jtLockIconButtonQuiet { opacity: .45; }',
            '.jtLockIconButtonQuiet:hover, .jtLockIconButtonQuiet:focus-visible { opacity: 1; }',
            '.jtLockInlineText { white-space: nowrap; }',
            '.jtLockInlineNote .jtForceButton, .jtLockInlineNote .jtLockIconButton { gap: .3em; align-items: center; font-size: 1em; }'
        ].join('\n');
        document.head.appendChild(style);
    }

    // Inline SVG (Material Icons, Apache 2.0) rather than the
    // material-icons font: themes often swap that font, which can draw both the same.
    const ICON_PATHS = {
        lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
        // Material Icons "no_encryption": a struck-through lock.
        lock_open: 'M21 21.78L4.22 5 3 6.22l2.04 2.04C4.42 8.6 4 9.25 4 10v10c0 1.1.9 2 2 2h12c.23 0 .45-.05.66-.12L19.78 23 21 21.78zM8.9 6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2H9.66L20 18.34V10c0-1.1-.9-2-2-2h-1V6c0-2.76-2.24-5-5-5-2.32 0-4.26 1.59-4.82 3.74L8.9 5.62V6z'
    };

    function createIcon(name) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'jtIcon jtIcon-' + name);
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', ICON_PATHS[name]);
        path.setAttribute('fill', 'currentColor');
        svg.appendChild(path);
        return svg;
    }

    function createNoteButton(label, onClick, className) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className || 'jtLockButton';
        if (typeof label === 'string') {
            button.textContent = label;
        } else {
            label.forEach(function (part) {
                button.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
            });
        }
        button.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            onClick(button);
        });
        return button;
    }

    // jellyfin-web's toast (components/toast/toast.ts) isn't reachable from a plugin,
    // so this reproduces its markup and timing; its styles and the theme apply as-is.
    function toast(message) {
        let container = document.querySelector('.toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.classList.add('toastContainer');
            document.body.appendChild(container);
        }
        const el = document.createElement('div');
        el.classList.add('toast');
        el.textContent = message;
        container.appendChild(el);
        setTimeout(function () {
            el.classList.add('toastVisible');
            setTimeout(function () {
                el.classList.add('toastHide');
                setTimeout(function () {
                    el.remove();
                }, 300);
            }, 3300);
        }, 300);
    }

    const NOTE_SELECTOR = '.jtLockNote, .jtLockInlineNote, .jtForceNote';

    // Never includes the notes' own buttons and links.
    function getControls(root) {
        const controls = root.matches('input, select, textarea, button') ? [root] : Array.prototype.slice.call(root.querySelectorAll('input, select, textarea, button'));
        return controls.filter(function (control) {
            return !control.closest(NOTE_SELECTOR);
        });
    }

    function disableControls(root) {
        getControls(root).forEach(function (control) {
            if (!control.disabled) {
                control.disabled = true;
                control.setAttribute('data-jt-disabled', '');
            }
        });
        root.querySelectorAll('[role="combobox"], [role="button"]').forEach(function (el) {
            if (el.closest(NOTE_SELECTOR)) {
                return;
            }
            if (!el.hasAttribute('data-jt-tabindex')) {
                el.setAttribute('data-jt-tabindex', el.getAttribute('tabindex') || '');
            }
            el.setAttribute('tabindex', '-1');
            el.setAttribute('aria-disabled', 'true');
        });
    }

    function enableControls(root) {
        const disabled = root.matches('[data-jt-disabled]') ? [root] : Array.prototype.slice.call(root.querySelectorAll('[data-jt-disabled]'));
        disabled.forEach(function (control) {
            control.disabled = false;
            control.removeAttribute('data-jt-disabled');
        });
        root.querySelectorAll('[data-jt-tabindex]').forEach(function (el) {
            const original = el.getAttribute('data-jt-tabindex');
            if (original) {
                el.setAttribute('tabindex', original);
            } else {
                el.removeAttribute('tabindex');
            }
            el.removeAttribute('data-jt-tabindex');
            el.removeAttribute('aria-disabled');
        });
    }

    function resolveFieldContainer(el) {
        let container = el.closest(LOCK_CONTAINERS);
        // A MUI TextField is a FormControl inside the FormControl holding its helper text.
        while (container && container.parentElement) {
            const outer = container.parentElement.closest('.MuiFormControl-root');
            if (!outer) {
                break;
            }
            container = outer;
        }
        return container || el.parentElement;
    }

    function resolveContainer(el, mode) {
        if (mode === 'group') {
            return el;
        }
        if (mode === 'inline') {
            return el.closest('label') || el.parentElement;
        }
        return resolveFieldContainer(el);
    }

    // The control holding the value: the checkbox, the <select>, or the text/number input
    // (MUI keeps the Select's current value on a hidden native input).
    function getValueControl(container) {
        return container.querySelector('input[type="checkbox"], input[type="radio"], select, textarea, input:not([type="hidden"])') ||
            container.querySelector('input');
    }

    // The parts of a container that belong to the setting itself. Other plugins inject
    // into Jellyfin's fields (KefinTweaks puts its Skin picker inside the React page's
    // Display mode FormControl), so for a MUI FormControl only its own Mui* children
    // count; those foreign parts are never dimmed, disabled or put above the note.
    function ownParts(container) {
        const isMui = container.classList.contains('MuiFormControl-root');
        return Array.prototype.filter.call(container.children, function (child) {
            if (child.matches(NOTE_SELECTOR)) {
                return false;
            }
            return !isMui || Array.prototype.some.call(child.classList, function (c) {
                return c.indexOf('Mui') === 0;
            });
        });
    }

    function placeNote(container, mode, note, kind) {
        const parts = mode === 'field' && container.classList.contains('MuiFormControl-root') ? ownParts(container) : null;
        if (container.jtNote && container.jtNote.isConnected) {
            container.jtNote.replaceWith(note);
        } else if (mode === 'inline') {
            container.appendChild(note);
        } else if (mode === 'group') {
            const title = Array.prototype.find.call(container.children, function (child) {
                return child.classList.contains('sectionTitle');
            });
            if (title) {
                title.insertAdjacentElement('afterend', note);
            } else {
                container.insertAdjacentElement('afterend', note);
            }
        } else if (parts && parts.length) {
            parts[parts.length - 1].insertAdjacentElement('afterend', note);
        } else if (container.tagName === 'LABEL') {
            // A checkbox whose container is its own <label class="checkboxContainer">:
            // inside it the note would sit inline after the text.
            container.insertAdjacentElement('afterend', note);
        } else {
            container.appendChild(note);
        }
        container.jtNote = note;
        container.jtNoteKind = kind;
    }

    // Other plugins may inject into the field after the note is placed (KefinTweaks
    // adds its Skin picker under the Display mode helper text), so keep the note right
    // after the field's own parts.
    function keepNoteInPlace(container, mode) {
        if (mode !== 'field' || !container.classList.contains('MuiFormControl-root') || !container.jtNote) {
            return;
        }
        const parts = ownParts(container);
        const last = parts[parts.length - 1];
        if (last && last.nextElementSibling !== container.jtNote) {
            last.insertAdjacentElement('afterend', container.jtNote);
        }
    }

    function removeNote(container) {
        if (container.jtNote) {
            container.jtNote.remove();
        }
        container.jtNote = null;
        container.jtNoteKind = null;
    }

    function hasNote(container, kind) {
        return !!(container.jtNote && container.jtNote.isConnected && container.jtNoteKind === kind);
    }

    // ---- The three states a control can be in: locked (forced), offered (admin, not
    // forced yet) and editing (admin, changing a forced value). ----

    function createLockedNote(state, container, rule) {
        if (rule.mode === 'inline') {
            // Inline notes carry short text too: on some pages (e.g. KefinTweaks' home
            // screen editor hides the native selects) they're the only marker left.
            const note = document.createElement('span');
            note.className = 'jtLockInlineNote';
            if (state.isAdmin) {
                const button = createNoteButton([createIcon('lock'), 'Forced for all users'], function () {
                    startEditing(state, container, rule);
                }, 'jtLockIconButton');
                button.title = 'Forced for all users by Jellyfin Tweaks. Click to change it.';
                note.appendChild(button);
            } else {
                note.title = 'Set by your server administrator.';
                note.appendChild(createIcon('lock'));
                const text = document.createElement('span');
                text.className = 'jtLockInlineText';
                text.textContent = 'Set by your administrator';
                note.appendChild(text);
            }
            return note;
        }

        const note = document.createElement('div');
        note.className = 'jtLockNote';
        note.appendChild(createIcon('lock'));
        const text = document.createElement('span');
        note.appendChild(text);
        if (!state.isAdmin) {
            text.textContent = 'Set by your server administrator.';
            return note;
        }
        text.textContent = 'Forced for all users by Jellyfin Tweaks.';
        note.appendChild(createNoteButton('Edit', function () {
            startEditing(state, container, rule);
        }));
        const link = document.createElement('a');
        link.href = CONFIG_PAGE_HREF;
        link.textContent = 'Plugin settings';
        note.appendChild(link);
        return note;
    }

    function createOfferNote(state, container, rule) {
        const force = function (button) {
            button.disabled = true;
            const control = getValueControl(container) || container;
            runSave(state, rule, { container: container, control: control }, 'force').then(null, function () {
                button.disabled = false;
            });
        };
        if (rule.mode === 'inline') {
            const note = document.createElement('span');
            note.className = 'jtLockInlineNote';
            const button = createNoteButton([createIcon('lock_open'), 'Force for all users'], force, 'jtLockIconButton jtLockIconButtonQuiet');
            button.title = 'Save the value shown here to Jellyfin Tweaks, forcing it for every user';
            note.appendChild(button);
            return note;
        }
        const note = document.createElement('div');
        note.className = 'jtForceNote';
        const button = createNoteButton([createIcon('lock_open'), 'Force for all users'], force, 'jtForceButton');
        button.title = 'Save the value shown here to Jellyfin Tweaks, forcing it for every user';
        note.appendChild(button);
        const link = document.createElement('a');
        link.className = 'jtForceLink';
        link.href = CONFIG_PAGE_HREF;
        link.textContent = 'Jellyfin Tweaks';
        link.title = 'Open the Jellyfin Tweaks plugin settings';
        note.appendChild(document.createTextNode('('));
        note.appendChild(link);
        note.appendChild(document.createTextNode(')'));
        return note;
    }

    function undim(container) {
        container.classList.remove('jtLocked');
        Array.prototype.forEach.call(container.querySelectorAll('.jtDimmed'), function (el) {
            el.classList.remove('jtDimmed');
        });
        enableControls(container);
    }

    function clearContainer(container) {
        undim(container);
        removeNote(container);
    }

    function lockContainer(state, container, rule) {
        container.classList.add('jtLocked');
        ownParts(container).forEach(function (part) {
            part.classList.add('jtDimmed');
            disableControls(part);
        });
        // Admins and users get different notes; rebuild when the signed-in user changes.
        const kind = state.isAdmin ? 'locked-admin' : 'locked';
        if (!hasNote(container, kind)) {
            placeNote(container, rule.mode, createLockedNote(state, container, rule), kind);
        }
        keepNoteInPlace(container, rule.mode);
    }

    function offerContainer(state, container, rule) {
        if (container.classList.contains('jtLocked')) {
            clearContainer(container);
        }
        if (!hasNote(container, 'offer')) {
            placeNote(container, rule.mode, createOfferNote(state, container, rule), 'offer');
        }
        keepNoteInPlace(container, rule.mode);
    }

    function snapshot(container) {
        return {
            values: getControls(container).map(function (control) {
                return [control, control.type === 'checkbox' || control.type === 'radio' ? control.checked : control.value];
            }),
            children: Array.prototype.slice.call(container.children)
        };
    }

    function restoreSnapshot(container, snap, mode) {
        if (mode === 'group') {
            // Restores reordered items (library order). Group containers are legacy markup.
            snap.children.forEach(function (child) {
                if (child.parentElement === container) {
                    container.appendChild(child);
                }
            });
        }
        snap.values.forEach(function (pair) {
            const control = pair[0];
            if (control.type === 'checkbox' || control.type === 'radio') {
                control.checked = pair[1];
            } else {
                control.value = pair[1];
            }
        });
    }

    // mode: 'force' and 'edit' write the control's value; 'unforce' switches it off.
    function runSave(state, rule, ctx, mode) {
        ctx.getViews = state.getViews;
        return ApiClient.getPluginConfiguration(pluginId).then(function (pluginConfig) {
            const step = mode === 'unforce'
                ? Promise.resolve(rule.edit.unforce(pluginConfig, ctx)).then(function () {
                    return { released: true };
                })
                : Promise.resolve(rule.edit.apply(pluginConfig, ctx)).then(function (result) {
                    if (mode === 'force' && result && result.released) {
                        throw jtUserError('That value means "don\'t manage" in Jellyfin Tweaks, so it can\'t be forced. Pick another value first.');
                    }
                    return result || {};
                });
            return step.then(function (result) {
                return ApiClient.updatePluginConfiguration(pluginId, pluginConfig).then(function () {
                    state.config = pluginConfig;
                    toast(result.released ? 'Saved. Jellyfin Tweaks no longer forces this setting.' : 'Saved. Jellyfin Tweaks now forces this for all users.');
                    state.refresh();
                    return result;
                });
            });
        }).catch(function (error) {
            if (!(error && error.jtUserMessage)) {
                console.error('[JellyTweaks] Failed to save plugin configuration:', error);
            }
            toast(error && error.jtUserMessage ? error.jtUserMessage : 'Couldn\'t save to Jellyfin Tweaks. Try the plugin settings page.');
            throw error;
        });
    }

    function startEditing(state, container, rule) {
        // A group (library order) may hold no form control at all.
        const control = getValueControl(container) || (rule.mode === 'group' ? container : null);
        if (!control) {
            return;
        }
        // A radio is edited together with the rest of its group.
        let targets = [container];
        if (control.type === 'radio' && control.name) {
            const scope = control.form || document;
            targets = Array.prototype.map.call(scope.querySelectorAll('input[type="radio"][name="' + control.name + '"]'), function (radio) {
                return resolveContainer(radio, rule.mode);
            });
        }
        const snaps = targets.map(function (target) {
            return snapshot(target);
        });
        targets.forEach(function (target) {
            undim(target);
            target.classList.add('jtEditing');
            if (target !== container) {
                removeNote(target);
            }
        });

        const inline = rule.mode === 'inline';
        const note = document.createElement(inline ? 'span' : 'div');
        note.className = inline ? 'jtLockInlineNote' : 'jtLockNote';
        note.appendChild(createIcon('lock_open'));
        if (!inline) {
            const text = document.createElement('span');
            text.textContent = 'Pick the value to force for all users.';
            note.appendChild(text);
        }

        const finish = function () {
            targets.forEach(function (target) {
                target.classList.remove('jtEditing');
            });
            removeNote(container);
            state.refresh();
        };
        const ctx = { container: container, control: control };
        const buttons = [];
        const busy = function (value) {
            buttons.forEach(function (b) {
                b.disabled = value;
            });
        };
        buttons.push(createNoteButton(inline ? 'Save' : 'Save for all users', function () {
            busy(true);
            runSave(state, rule, ctx, 'edit').then(finish, function () {
                busy(false);
            });
        }));
        if (rule.edit.unforce) {
            buttons.push(createNoteButton('Stop forcing', function () {
                busy(true);
                runSave(state, rule, ctx, 'unforce').then(finish, function () {
                    busy(false);
                });
            }));
        }
        buttons.push(createNoteButton('Cancel', function () {
            targets.forEach(function (target, i) {
                restoreSnapshot(target, snaps[i], rule.mode);
            });
            finish();
        }, 'jtLockButton jtLockButtonQuiet'));
        buttons.forEach(function (b) {
            note.appendChild(b);
        });

        placeNote(container, rule.mode, note, 'editing');
        if (control.focus) {
            control.focus();
        }
    }

    // Module-level so edit specs that act on the whole page can reach the cached views.
    const state = {
        isAdmin: false,
        config: null,
        refresh: function () {}
    };

    function installSettingsLocks(config) {
        state.config = config;
        const rules = getLockRules();
        injectLockStyles();

        let viewsPromise = null;
        state.getViews = function () {
            if (!viewsPromise) {
                viewsPromise = Promise.resolve(ApiClient.getUserViews({ includeHidden: true }, ApiClient.getCurrentUserId()))
                    .then(function (result) {
                        return (result && result.Items) || [];
                    }).catch(function () {
                        return [];
                    });
            }
            return viewsPromise;
        };

        // Signing out and in as someone else doesn't reload the page, so the admin
        // check follows the signed-in user instead of being read once.
        let userKey = null;
        const checkUser = function () {
            const userId = ApiClient.getCurrentUserId && ApiClient.getCurrentUserId();
            if (userId === userKey) {
                return;
            }
            userKey = userId;
            state.isAdmin = false;
            viewsPromise = null;
            if (userId) {
                Promise.resolve(ApiClient.getCurrentUser()).then(function (user) {
                    if (userKey === userId) {
                        state.isAdmin = !!(user && user.Policy && user.Policy.IsAdministrator);
                        schedule();
                    }
                }).catch(function () {});
            }
        };

        let pending = false;
        const apply = function () {
            pending = false;
            checkUser();
            const signedIn = !!userKey;
            rules.forEach(function (rule) {
                document.querySelectorAll(rule.selector).forEach(function (el) {
                    const container = resolveContainer(el, rule.mode);
                    if (!container || container.classList.contains('jtEditing')) {
                        return;
                    }
                    // The sign-in form's "Remember me" is not a user setting.
                    if (!signedIn || el.closest('#loginPage')) {
                        if (container.jtNote || container.classList.contains('jtLocked')) {
                            clearContainer(container);
                        }
                        return;
                    }
                    if (rule.isForced(state.config, el)) {
                        lockContainer(state, container, rule);
                    } else if (state.isAdmin) {
                        offerContainer(state, container, rule);
                    } else if (container.jtNote || container.classList.contains('jtLocked')) {
                        clearContainer(container);
                    }
                });
            });
        };
        const schedule = function () {
            if (!pending) {
                pending = true;
                setTimeout(apply, 50);
            }
        };
        state.refresh = schedule;

        new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
        schedule();
    }

    function initialize() {
        checkInterval = setInterval(() => {
            if (typeof window.ApiClient?.getCurrentUserId === 'function') {
                const userId = window.ApiClient.getCurrentUserId();
                if (userId) {
                    clearInterval(checkInterval);
                    runTweaks(userId);
                }
            }
        }, 300);

        setTimeout(() => clearInterval(checkInterval), 30000);
    }

    initialize();

})();
