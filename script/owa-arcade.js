/**
 * Open Web Arcade Arcade Edition enhancements for A Dark Room.
 * Preserves 100% compatibility with existing localStorage.gameState saves.
 */
(function() {
	var BUILDING_WEIGHTS = {
		'trap': 15,
		'cart': 40,
		'hut': 35,
		'lodge': 80,
		'trading post': 100,
		'tannery': 100,
		'smokehouse': 100,
		'workshop': 150,
		'steelworks': 200,
		'armoury': 250
	};

	var OWA_ARCADE = window.OWA_ARCADE = {
		_initialized: false,
		_hasActed: false,
		_initialScore: 0,
		_lastPostedScore: 0,
		_lastPostTime: 0,
		_pendingTimer: null,
		_rafId: null,
		_ambientEl: null,
		_scoreEl: null,

		init: function() {
			if (this._initialized) return;
			this._initialized = true;

			this._buildChrome();
			this._initialScore = this.computeScore();
			this._lastPostedScore = this._initialScore;
			this._renderScore(this._initialScore, false);
			this._updateAmbient();
			this._syncDarkClass();
			this._fitViewport();
			OWA_PHONE.init();

			$(window).on('resize orientationchange', function() {
				OWA_ARCADE._fitViewport();
				OWA_PHONE.apply();
			});

			// Track real player interactions so restored saves are never auto-posted on load
			$(document).on('pointerdown keydown', function(e) {
				if (e.type === 'keydown' && (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' || e.key === 'Tab')) {
					return;
				}
				OWA_ARCADE._hasActed = true;
			});

			$.Dispatch('stateUpdate').subscribe(function() {
				OWA_ARCADE.onStateChange();
			});

			this._startHeartbeat();
			if (window.OWA && typeof window.OWA.ready === 'function') {
				window.OWA.ready();
			}
		},

		_buildChrome: function() {
			if (!$('#owaAmbient').length) {
				this._ambientEl = $('<div>').attr('id', 'owaAmbient').prependTo('body');
			} else {
				this._ambientEl = $('#owaAmbient');
			}

			if (!$('#owaHud').length) {
				var hud = $('<div>').attr('id', 'owaHud').appendTo('body');
				this._scoreEl = $('<span>').attr('id', 'owaScore').text('score: 0').appendTo(hud);
				$('<span>').attr('id', 'owaKeyHint').text('space: act · ← →: tabs · l: lights · m: sound').appendTo(hud);
			} else {
				this._scoreEl = $('#owaScore');
			}
		},

		_fitViewport: function() {
			var wrapper = document.getElementById('wrapper');
			if (!wrapper) return;
			if (OWA_PHONE.isOn()) {
				wrapper.style.transform = 'none';
				return;
			}
			var vw = window.innerWidth || 920;
			var vh = window.innerHeight || 720;
			var availW = Math.max(300, vw - 20);
			var availH = Math.max(300, vh - 40);
			var scale = Math.min(1, availW / 920, availH / 720);
			wrapper.style.transform = scale < 0.999 ? 'scale(' + scale.toFixed(4) + ')' : 'none';
		},

		_isDark: function() {
			return Boolean((typeof $SM !== 'undefined' && $SM.get('config.lightsOff')) ||
				(typeof Engine !== 'undefined' && Engine.isLightsOff && Engine.isLightsOff()));
		},

		_syncDarkClass: function() {
			if (this._isDark()) {
				$('body').addClass('owa-dark');
			} else {
				$('body').removeClass('owa-dark');
			}
		},

		_updateAmbient: function() {
			if (!this._ambientEl) return;
			var fire = $SM.get('game.fire.value', true) || 0;
			var temp = $SM.get('game.temperature.value', true) || 0;
			var dark = this._isDark();
			var warmth = Math.min(1, (fire * 0.16 + temp * 0.09));

			if (warmth <= 0.01) {
				this._ambientEl.css({
					opacity: dark ? 0.22 : 0.08,
					background: dark
						? 'radial-gradient(circle at 46% 32%, rgba(90, 105, 130, 0.14), rgba(15, 16, 14, 0) 68%)'
						: 'radial-gradient(circle at 46% 32%, rgba(160, 175, 195, 0.12), rgba(255, 255, 255, 0) 68%)'
				});
			} else {
				var alpha = dark ? (0.09 + warmth * 0.22) : (0.025 + warmth * 0.065);
				var color = dark
					? 'rgba(214, 122, 42, ' + alpha.toFixed(3) + ')'
					: 'rgba(224, 148, 68, ' + alpha.toFixed(3) + ')';
				this._ambientEl.css({
					opacity: 1,
					background: 'radial-gradient(circle at 46% 28%, ' + color + ', rgba(0, 0, 0, 0) 64%)'
				});
			}
		},

		_startHeartbeat: function() {
			var self = this;
			var tick = function(ts) {
				if (self._ambientEl && $SM && ($SM.get('game.fire.value', true) || 0) >= 2) {
					var flicker = 0.92 + Math.sin(ts * 0.0022) * 0.05 + Math.sin(ts * 0.0057) * 0.03;
					self._ambientEl[0].style.opacity = flicker.toFixed(3);
				}
				self._rafId = window.requestAnimationFrame(tick);
			};
			this._rafId = window.requestAnimationFrame(tick);
		},

		recordAction: function(kind) {
			this._hasActed = true;
			if (kind === 'fire' || kind === 'gather') {
				var cur = $SM.get('playStats.owaActions', true) || 0;
				if (cur < 20) {
					$SM.set('playStats.owaActions', cur + 1, true);
				}
			}
			this.onStateChange();
		},

		computeScore: function() {
			if (typeof $SM === 'undefined') return 0;
			var score = 0;

			// Base upstream score (stores, weapons, ammo, alien alloy, fleet beacon, ship hull) + prestige
			try {
				if (typeof Score !== 'undefined' && typeof Prestige !== 'undefined' && typeof Ship !== 'undefined') {
					var baseScore = Score.totalScore();
					if (Number.isFinite(baseScore)) {
						score += baseScore;
					}
				}
			} catch (e) {}

			// Early-game & mid-game milestones so scores climb meaningfully from minute one
			var fireVal = $SM.get('game.fire.value', true) || 0;
			var tempVal = $SM.get('game.temperature.value', true) || 0;
			var builderLvl = $SM.get('game.builder.level');
			var actions = Math.min(20, $SM.get('playStats.owaActions', true) || 0);

			if (fireVal > 0 || (typeof builderLvl === 'number' && builderLvl >= 0)) {
				score += 20;
			}
			score += fireVal * 5 + tempVal * 5 + actions * 5;

			if (typeof builderLvl === 'number' && builderLvl >= 0) {
				score += (builderLvl + 1) * 25;
			}

			// Locations unlocked
			if ($SM.get('features.location.outside')) score += 30;
			if ($SM.get('stores.compass', true) > 0) score += 100;
			if ($SM.get('features.location.fabricator')) score += 200;
			if ($SM.get('features.location.spaceShip')) score += 250;

			// Village buildings & population
			var buildings = $SM.get('game.buildings');
			if (buildings && typeof buildings === 'object') {
				for (var b in buildings) {
					var count = buildings[b] || 0;
					var weight = BUILDING_WEIGHTS[b] || 40;
					score += count * weight;
				}
			}
			score += ($SM.get('game.population', true) || 0) * 10;

			// Character perks
			var perks = $SM.get('character.perks');
			if (perks && typeof perks === 'object') {
				score += Object.keys(perks).length * 120;
			}

			// World exploration tiles revealed
			var mask = $SM.get('game.world.mask');
			if (Array.isArray(mask)) {
				var revealed = 0;
				for (var x = 0; x < mask.length; x++) {
					var col = mask[x];
					if (!Array.isArray(col)) continue;
					for (var y = 0; y < col.length; y++) {
						if (col[y]) revealed++;
					}
				}
				score += Math.min(4000, revealed * 2);
			}

			return Math.max(0, Math.floor(score));
		},

		_renderScore: function(val, pulse) {
			if (!this._scoreEl) return;
			this._scoreEl.text('score: ' + val);
			if (pulse) {
				this._scoreEl.addClass('bump');
				clearTimeout(this._bumpTimer);
				var el = this._scoreEl;
				this._bumpTimer = setTimeout(function() {
					el.removeClass('bump');
				}, 500);
			}
		},

		onStateChange: function() {
			this._syncDarkClass();
			this._updateAmbient();

			var score = this.computeScore();
			var increased = score > this._lastPostedScore;
			this._renderScore(score, this._hasActed && increased);

			if (this._hasActed && score > 0 && score > this._lastPostedScore) {
				this._scheduleScorePost(score, true);
			}
		},

		_scheduleScorePost: function(score, checkpoint) {
			var self = this;
			var now = Date.now();
			var elapsed = now - this._lastPostTime;
			var send = function(val) {
				self._lastPostedScore = Math.max(self._lastPostedScore, val);
				self._lastPostTime = Date.now();
				if (window.OWA && typeof window.OWA.score === 'function') {
					window.OWA.score(val, checkpoint ? { unit: 'pts', checkpoint: true } : { unit: 'pts' });
				}
			};
			if (!checkpoint || elapsed >= 1800) {
				clearTimeout(this._pendingTimer);
				this._pendingTimer = null;
				send(score);
			} else if (!this._pendingTimer) {
				this._pendingTimer = setTimeout(function() {
					self._pendingTimer = null;
					var latest = self.computeScore();
					if (latest > self._lastPostedScore) {
						send(latest);
					}
				}, 1800 - elapsed);
			}
		},

		postFinalScore: function() {
			var finalScore = Math.max(this.computeScore(), this._lastPostedScore);
			if (finalScore > 0) {
				this._scheduleScorePost(finalScore, false);
			}
		},

		openCredits: function() {
			Events.startEvent({
				title: _('A Dark Room — Arcade Edition'),
				scenes: {
					start: {
						text: [
							_('a minimalist text adventure by michael townsend and doublespeak games.'),
							_('released under the mozilla public license 2.0.'),
							OWA_PHONE.isOn() ?
								_('on the map, touch beside the @ to walk and hold to keep walking. in space, the ship follows your thumb.') :
								_('keys: space or enter acts · 1–9 picks choices · ← → switches places · l toggles lights · m toggles sound.')
						],
						buttons: {
							'close': {
								text: _('close'),
								nextScene: 'end'
							}
						}
					}
				}
			});
		},

		handleKeyDown: function(e) {
			var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
			if (tag === 'TEXTAREA' || tag === 'INPUT') {
				return false;
			}
			var code = e.which || e.keyCode;

			// Prevent browser scroll on arrows and space
			if (code === 32 || code === 37 || code === 38 || code === 39 || code === 40) {
				e.preventDefault();
			}

			// Ignore auto-repeat on action shortcuts
			if (e.repeat) {
				return false;
			}

			// M = mute toggle, L = lights off/on (safe in all screens)
			if (code === 77) {
				Engine.toggleVolume();
				return true;
			}
			if (code === 76) {
				Engine.turnLightsOff();
				OWA_ARCADE._syncDarkClass();
				OWA_ARCADE._updateAmbient();
				return true;
			}

			// Active event modal keyboard shortcuts (Enter/Space = primary choice, 1-9 = indexed choice, Esc = dismiss)
			var eventEl = $('#event');
			if (eventEl.length > 0) {
				if (code === 27) {
					var dismiss = eventEl.find('#buttons .button:not(.disabled)').filter(function() {
						var txt = $(this).text().trim().toLowerCase();
						return txt === 'close' || txt === 'cancel' || txt === 'no' || txt === 'got it' || txt === 'leave';
					}).first();
					if (dismiss.length) {
						dismiss.click();
						return true;
					}
				}
				if (code >= 49 && code <= 57) {
					var idx = code - 49;
					var choice = eventEl.find('#buttons .button:not(.disabled)').eq(idx);
					if (choice.length) {
						choice.click();
						return true;
					}
				}
				if (code === 32 || code === 13) {
					var firstChoice = eventEl.find('#buttons .button:not(.disabled)').first();
					if (firstChoice.length) {
						firstChoice.click();
						return true;
					}
				}
				return true;
			}

			// Do not steal keys from World or Space modules
			if (Engine.activeModule === World || Engine.activeModule === Space) {
				return false;
			}

			// Primary action button on Room / Outside / Path / Ship
			if (code === 32 || code === 13) {
				var candidates = [];
				if (Engine.activeModule === Room) {
					candidates = ['#lightButton', '#stokeButton'];
				} else if (typeof Outside !== 'undefined' && Engine.activeModule === Outside) {
					candidates = ['#gatherButton', '#trapsButton'];
				} else if (typeof Path !== 'undefined' && Engine.activeModule === Path) {
					candidates = ['#embarkButton'];
				} else if (typeof Ship !== 'undefined' && Engine.activeModule === Ship) {
					candidates = ['#liftoffButton'];
				}
				for (var i = 0; i < candidates.length; i++) {
					var btn = $(candidates[i]);
					if (btn.length && btn.is(':visible') && !btn.hasClass('disabled')) {
						btn.click();
						return true;
					}
				}
			}

			return false;
		}
	};
})();
