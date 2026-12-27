/**
 * Open Web Arcade: the phone layout of A Dark Room.
 *
 * css/owa-phone.css sits behind one media query (on its link tag, #owaPhoneCss). This file asks the
 * same query and supplies what a stylesheet cannot: the width the panels slide by, the scrolling
 * list, a map window that follows the wanderer, and thumbs for the map and the ship.
 * On a computer every function here answers with the size the game always had.
 */
(function() {
	var PANEL = 700;
	var HOLD = 260;    // ms a thumb rests before the wanderer keeps walking
	var STRIDE = 130;  // ms between steps while walking
	var SWIPE = 22;    // px a thumb travels before it counts as a direction
	var LIFT = 56;     // px the ship flies above the thumb, so the thumb never hides it

	var query = null;

	var OWA_PHONE = window.OWA_PHONE = {

		isOn: function() {
			if (query === null) {
				var link = document.getElementById('owaPhoneCss');
				query = link && window.matchMedia ? window.matchMedia(link.media) : { matches: false };
			}
			return query.matches;
		},

		// The width of one panel, and the height of the space above the menu
		width: function() {
			return this.isOn() ? document.documentElement.clientWidth : PANEL;
		},

		height: function() {
			return this.isOn() ? $('#content').height() : PANEL;
		},

		init: function() {
			// The swipe library takes every touch away from scrolling, and the thumbs below replace it
			document.getElementById('outerSlider').addEventListener('touchstart', function(e) {
				if (OWA_PHONE.isOn()) e.stopPropagation();
			}, { passive: true });

			$('body').on('click', '#stores.owaIncome', function() {
				if (OWA_PHONE.isOn()) OWA_PHONE.openIncome();
			});
			$('.customSelect').on('click', function() {
				if (OWA_PHONE.isOn()) OWA_PHONE.openLanguages();
			});
			$.Dispatch('stateUpdate').subscribe(function() {
				if (OWA_PHONE.isOn()) OWA_PHONE.markIncome();
			});

			this.apply();
		},

		// Runs at the start and whenever the screen changes size
		apply: function() {
			var on = this.isOn();
			if (on !== Boolean(this._applied)) {
				this._applied = on;
				if (on) {
					$('<div>').attr('id', 'owaScroll').append($('#storesContainer'), $('#locationSlider')).appendTo('#main');
					if (Engine.activeModule === Space) this.flyWithThumb();
				} else {
					$('#locationSlider').css('height', '').appendTo('#main');
					$('#storesContainer').prependTo('#roomPanel');
					$('#map').css('transform', '').appendTo('#worldOuter');
					$('#owaScroll, #owaMapView, #owaMapHint, #owaSteer').remove();
				}
			}
			if (!on && !this._wasOn) return;
			// A place that is sliding in or fading out finishes first, the game waits for its end
			if ($('#outerSlider').is(':animated')) {
				clearTimeout(this._later);
				this._later = setTimeout(function() { OWA_PHONE.apply(); }, 400);
				return;
			}
			this._wasOn = on;

			Engine.updateSlider();
			Engine.updateOuterSlider();
			var module = Engine.activeModule;
			var inside = module && module.panel && module.panel.parent().is('#locationSlider');
			if (inside) {
				var place = $('.location').index(module.panel);
				$('#locationSlider').stop(true).css('left', -(place * this.width()) + 'px');
				$('#storesContainer').stop(true).css('right', -(place * this.width()) + 'px');
			}
			$('#outerSlider').css({
				left: module === World ? -this.width() + 'px' : '0px',
				top: module === Space ? this.height() + 'px' : '0px'
			});
			if (on) {
				this.watch();
				this.fit();
				this.markIncome();
				if (module === World) this.followWanderer();
			}
		},

		// The scrolling list is as tall as the place that shows
		watch: function() {
			if (!this.isOn() || !window.ResizeObserver) return;
			if (!this._observer) {
				this._observer = new ResizeObserver(function() {
					OWA_PHONE.fit();
					if (Engine.activeModule === World) OWA_PHONE.followWanderer();
				});
			}
			var observer = this._observer;
			$('#locationSlider > .location').each(function() {
				if (!$(this).data('owaWatched')) {
					$(this).data('owaWatched', true);
					observer.observe(this);
				}
			});
		},

		fit: function() {
			var panel = Engine.activeModule && Engine.activeModule.panel;
			if (!this.isOn() || !panel || !panel.parent().is('#locationSlider')) return;
			$('#locationSlider').css('height', panel.outerHeight() + 'px');
		},

		arrive: function(duration) {
			if (!this.isOn()) return;
			this.fit();
			$('#owaScroll').stop(true).animate({ scrollTop: 0 }, duration);
			// The weapons fade out in some places (Engine.travelTo), and their room closes with them
			var module = Engine.activeModule, weapons = $('#weapons');
			var armed = module === Room || module === Path || module === Fabricator;
			weapons.animate({ marginBottom: armed ? 0 : -(weapons.outerHeight() + 20) }, { queue: false, duration: duration });
		},

		// What a pointer would read by resting on a store
		markIncome: function() {
			var stores = $('#stores');
			stores.attr('data-income', _('income')).toggleClass('owaIncome', stores.find('.tooltip').length > 0);
		},

		openIncome: function() {
			var lines = [];
			$('#stores .storeRow').each(function() {
				var tip = $(this).children('.tooltip');
				if (!tip.length) return;
				var parts = [];
				var values = tip.children('.row_val');
				tip.children('.row_key').each(function(i) {
					var value = values.eq(i).text();
					if ($(this).hasClass('total') && values.length < 3) return;
					parts.push($(this).text() + (value ? ' ' + value : ''));
				});
				lines.push($(this).children('.row_key').text() + ': ' + parts.join(', '));
			});
			Events.startEvent({
				title: _('income'),
				scenes: { start: { text: lines, buttons: { 'close': { text: _('close'), nextScene: 'end' } } } }
			});
			Events.eventPanel().addClass('owaLines');
		},

		openLanguages: function() {
			var buttons = {};
			$.each(langs, function(name, display) {
				buttons[name] = {
					text: display,
					nextScene: 'end',
					onChoose: function() { Engine.switchLanguage($('<li>').data('language', name)); }
				};
			});
			buttons.close = { text: _('close'), nextScene: 'end' };
			Events.startEvent({ title: _('language.'), scenes: { start: { text: [], buttons: buttons } } });
			Events.eventPanel().addClass('owaList');
		},

		// The map at its own size, moved so that the wanderer stands in the middle
		followWanderer: function() {
			var map = $('#map');
			if (!this.isOn() || !map.length || !World.curPos) return;
			var view = $('#owaMapView');
			if (!view.length) {
				view = $('<div>').attr('id', 'owaMapView').appendTo('#worldOuter');
				$('<div>').attr('id', 'owaMapHint').appendTo('#worldOuter');
				this._walkWithThumb(view[0]);
				if (this._observer) this._observer.observe(view[0]);
			}
			if (!map.parent().is(view)) map.appendTo(view);

			var tiles = World.RADIUS * 2 + 1;
			var tileX = map.outerWidth() / tiles, tileY = map.outerHeight() / tiles;
			var x = Math.round(view.width() / 2 - (World.curPos[0] + 0.5) * tileX);
			var y = Math.round(view.height() / 2 - (World.curPos[1] + 0.5) * tileY);
			map.css('transform', 'translate(' + x + 'px, ' + y + 'px)');
			$('#owaMapHint').text(this._landmarksInView(view.width() / tileX / 2, view.height() / tileY / 2));
		},

		// The names a pointer would show, nearest first
		_landmarksInView: function(reachX, reachY) {
			if (!World.state || !World.state.map) return '';
			var seen = {}, found = [];
			for (var i = 0; i <= World.RADIUS * 2; i++) {
				for (var j = 0; j <= World.RADIUS * 2; j++) {
					var dx = Math.abs(i - World.curPos[0]), dy = Math.abs(j - World.curPos[1]);
					if (!World.state.mask[i][j] || dx > reachX || dy > reachY || dx + dy === 0) continue;
					var c = World.state.map[i][j];
					var label = c === World.TILE.VILLAGE ? _('The&nbsp;Village') : World.LANDMARKS[c] && World.LANDMARKS[c].label;
					if (!label || (c === World.TILE.OUTPOST && World.outpostUsed(i, j))) continue;
					if (!(c in seen) || seen[c].far > dx + dy) {
						seen[c] = { far: dx + dy, text: c + ' ' + $('<i>').html(label).text().toLowerCase() };
					}
				}
			}
			for (var k in seen) found.push(seen[k]);
			found.sort(function(a, b) { return a.far - b.far; });
			var names = found.slice(0, 4).map(function(f) { return f.text; }).join(' \u00b7 ');
			return this._walked ? names : _('touch beside the @ to walk, hold to keep walking.');
		},

		// A touch beside the wanderer is a step that way, a held one keeps walking, a swipe gives the direction
		_walkWithThumb: function(view) {
			var thumb = null, timer = null, heading = null, fromX = 0, fromY = 0, walking = false;

			var stop = function() {
				clearTimeout(timer);
				timer = thumb = null;
				walking = false;
			};
			var step = function() {
				if (Engine.activeModule !== World || Engine.keyLock || !World.state) {
					stop();
					return;
				}
				OWA_PHONE._walked = true;
				World['move' + heading]();
			};
			var walk = function() {
				walking = true;
				step();
				if (thumb !== null) timer = setTimeout(walk, STRIDE);
			};
			var towards = function(dx, dy) {
				return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'East' : 'West') : (dy > 0 ? 'South' : 'North');
			};

			view.addEventListener('pointerdown', function(e) {
				if (thumb !== null || !OWA_PHONE.isOn() || (e.pointerType === 'mouse' && e.button !== 0)) return;
				var box = view.getBoundingClientRect();
				thumb = e.pointerId;
				fromX = e.clientX;
				fromY = e.clientY;
				heading = towards(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
				if (view.setPointerCapture) view.setPointerCapture(thumb);
				clearTimeout(timer);
				timer = setTimeout(walk, HOLD);
			});
			view.addEventListener('pointermove', function(e) {
				if (e.pointerId !== thumb) return;
				var dx = e.clientX - fromX, dy = e.clientY - fromY;
				if (dx * dx + dy * dy < SWIPE * SWIPE) return;
				var next = towards(dx, dy);
				fromX = e.clientX;
				fromY = e.clientY;
				if (walking && next === heading) return;
				heading = next;
				clearTimeout(timer);
				walk();
			});
			view.addEventListener('pointerup', function(e) {
				if (e.pointerId !== thumb) return;
				if (!walking) step();
				stop();
			});
			view.addEventListener('pointercancel', function(e) {
				if (e.pointerId === thumb) stop();
			});
			// The game's own click handler measures the whole map, the window has already answered
			view.addEventListener('click', function(e) {
				if (OWA_PHONE.isOn()) e.stopPropagation();
			}, true);
		},

		// The ship flies to the thumb, no faster than it does with keys
		flyWithThumb: function() {
			Space.target = null;
			if (!this.isOn()) return;
			Space.lastMove = null; // the time since the last flight is no way to travel
			if (!$('#owaSteer').length) {
				$('<div>').attr('id', 'owaSteer').text(_('hold a thumb below the @ and lead it past the debris.')).appendTo(Space.panel);
			}
			$('#owaSteer').stop(true).css('opacity', 1);
			if (this._flying) return;
			this._flying = true;
			var panel = Space.panel[0], thumb = null;
			var lead = function(e) {
				if (e.pointerId !== thumb) return;
				var box = panel.getBoundingClientRect();
				Space.target = { x: e.clientX - box.left, y: e.clientY - box.top - LIFT };
			};
			panel.addEventListener('pointerdown', function(e) {
				if (thumb !== null || !OWA_PHONE.isOn() || Space.done) return;
				thumb = e.pointerId;
				if (panel.setPointerCapture) panel.setPointerCapture(thumb);
				lead(e);
				$('#owaSteer').animate({ opacity: 0 }, 600);
			});
			panel.addEventListener('pointermove', lead);
			var letGo = function(e) {
				if (e.pointerId !== thumb) return;
				thumb = null;
				Space.target = null;
			};
			panel.addEventListener('pointerup', letGo);
			panel.addEventListener('pointercancel', letGo);
			panel.addEventListener('lostpointercapture', letGo);
		}
	};
})();
