var Module;

// DEBUG MODE FLAG
const DEBUG_MODE = false;
let a = () => {
  DEBUG_MODE ? console.log('Debug mode enabled!') : null;
};
a();

// silly funny progress bar
function asciiProgressBar(current, total, length = 30) {
  if (total === 0) {
    return '[Error: total is zero]';
  }
  const proportion = current / total;
  const filledLength = Math.round(length * proportion);
  const bar = '#'.repeat(filledLength) + '-'.repeat(length - filledLength);
  const percent = (proportion * 100).toFixed(1);
  return `[${bar}] ${percent}%`;
}

if (typeof Module === 'undefined')
  Module = eval(
    '(function() { try { return Module || {} } catch(e) { return {} } })()',
  );

if (!Module.expectedDataFileDownloads) {
  Module.expectedDataFileDownloads = 0;
  // Module.finishedDataFileDownloads = 0;
}
Module.expectedDataFileDownloads++;
(function () {
  var loadPackage = function (metadata) {
    var PACKAGE_PATH;
    if (typeof window === 'object') {
      PACKAGE_PATH = window['encodeURIComponent'](
        window.location.pathname
          .toString()
          .substring(0, window.location.pathname.toString().lastIndexOf('/')) +
          '/',
      );
    } else if (typeof location !== 'undefined') {
      // worker
      PACKAGE_PATH = encodeURIComponent(
        location.pathname
          .toString()
          .substring(0, location.pathname.toString().lastIndexOf('/')) + '/',
      );
    } else {
      throw 'using preloaded data can only be done on a web page or in a web worker';
    }
    var PACKAGE_NAME = 'game.data';
    var REMOTE_PACKAGE_BASE = 'game.data';
    if (
      typeof Module['locateFilePackage'] === 'function' &&
      !Module['locateFile']
    ) {
      Module['locateFile'] = Module['locateFilePackage'];
      Module.printErr(
        'warning: you defined Module.locateFilePackage, that has been renamed to Module.locateFile (using your locateFilePackage for now)',
      );
    }

    // var REMOTE_PACKAGE_NAME =
    //   typeof Module["locateFile"] === "function"
    //     ? Module["locateFile"](REMOTE_PACKAGE_BASE)
    //     : (Module["filePackagePrefixURL"] || "") + REMOTE_PACKAGE_BASE;

    // use file from custom cdn if not in DEBUG_MODE
    var REMOTE_PACKAGE_NAME = DEBUG_MODE
      ? typeof Module['locateFile'] === 'function'
        ? Module['locateFile'](REMOTE_PACKAGE_BASE)
        : (Module['filePackagePrefixURL'] || '') + REMOTE_PACKAGE_BASE
      : 'https://telatro-cdn.tomcat.sh/game.data';

    var REMOTE_PACKAGE_SIZE = metadata.remote_package_size;
    var PACKAGE_UUID = metadata.package_uuid;

    function fetchRemotePackage(packageName, packageSize, callback, errback) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', packageName, true);
      xhr.responseType = 'arraybuffer';
      xhr.onprogress = function (event) {
        var url = packageName;
        var size = packageSize;
        if (event.total) size = event.total;
        if (event.loaded) {
          if (!xhr.addedTotal) {
            xhr.addedTotal = true;
            if (!Module.dataFileDownloads) Module.dataFileDownloads = {};
            Module.dataFileDownloads[url] = {
              loaded: event.loaded,
              total: size,
            };
          } else {
            Module.dataFileDownloads[url].loaded = event.loaded;
          }
          var total = 0;
          var loaded = 0;
          var num = 0;
          for (var download in Module.dataFileDownloads) {
            var data = Module.dataFileDownloads[download];
            total += data.total;
            loaded += data.loaded;
            num++;
          }
          total = Math.ceil((total * Module.expectedDataFileDownloads) / num);
          if (Module['setStatus'])
            Module['setStatus'](
              // "Downloading data... (" + loaded + "/" + total + ")"
              `Downloading data... ${asciiProgressBar(
                loaded,
                total,
                50,
              )} (${loaded}B/${total}B)`,
            );
        } else if (!Module.dataFileDownloads) {
          if (Module['setStatus']) Module['setStatus']('Downloading data...');
        }
      };
      xhr.onerror = function (event) {
        throw new Error('NetworkError for: ' + packageName);
      };
      xhr.onload = function (event) {
        if (
          xhr.status == 200 ||
          xhr.status == 304 ||
          xhr.status == 206 ||
          (xhr.status == 0 && xhr.response)
        ) {
          // file URLs can return 0
          var packageData = xhr.response;
          callback(packageData);
        } else {
          throw new Error(xhr.statusText + ' : ' + xhr.responseURL);
        }
      };
      xhr.send(null);
    }

    function handleError(error) {
      console.error('package error:', error);
    }

    function runWithFS() {
      function assert(check, msg) {
        if (!check) throw msg + new Error().stack;
      }
      Module['FS_createPath']('/', 'engine', true, true);
      Module['FS_createPath']('/', 'functions', true, true);
      Module['FS_createPath']('/', 'localization', true, true);
      Module['FS_createPath']('/', 'resources', true, true);
      Module['FS_createPath']('/resources', 'fonts', true, true);
      Module['FS_createPath']('/resources', 'shaders', true, true);
      Module['FS_createPath']('/resources', 'sounds', true, true);
      Module['FS_createPath']('/resources', 'textures', true, true);
      Module['FS_createPath']('/resources/textures', '1x', true, true);
      Module['FS_createPath']('/resources/textures/1x', 'collabs', true, true);
      Module['FS_createPath']('/resources/textures', '2x', true, true);
      Module['FS_createPath']('/resources/textures/2x', 'collabs', true, true);

      function DataRequest(start, end, crunched, audio) {
        this.start = start;
        this.end = end;
        this.crunched = crunched;
        this.audio = audio;
      }
      DataRequest.prototype = {
        requests: {},
        open: function (mode, name) {
          this.name = name;
          this.requests[name] = this;
          Module['addRunDependency']('fp ' + this.name);
        },
        send: function () {},
        onload: function () {
          var byteArray = this.byteArray.subarray(this.start, this.end);

          this.finish(byteArray);
        },
        finish: function (byteArray) {
          var that = this;

          Module['FS_createDataFile'](
            this.name,
            null,
            byteArray,
            true,
            true,
            true,
          ); // canOwn this data in the filesystem, it is a slide into the heap that will never change
          Module['removeRunDependency']('fp ' + that.name);

          this.requests[this.name] = null;
        },
      };

      var files = metadata.files;
      for (i = 0; i < files.length; ++i) {
        new DataRequest(
          files[i].start,
          files[i].end,
          files[i].crunched,
          files[i].audio,
        ).open('GET', files[i].filename);
      }

      var indexedDB =
        window.indexedDB ||
        window.mozIndexedDB ||
        window.webkitIndexedDB ||
        window.msIndexedDB;
      var IDB_RO = 'readonly';
      var IDB_RW = 'readwrite';
      var DB_NAME = 'EM_PRELOAD_CACHE';
      var DB_VERSION = 1;
      var METADATA_STORE_NAME = 'METADATA';
      var PACKAGE_STORE_NAME = 'PACKAGES';
      function openDatabase(callback, errback) {
        try {
          var openRequest = indexedDB.open(DB_NAME, DB_VERSION);
        } catch (e) {
          return errback(e);
        }
        openRequest.onupgradeneeded = function (event) {
          var db = event.target.result;

          if (db.objectStoreNames.contains(PACKAGE_STORE_NAME)) {
            db.deleteObjectStore(PACKAGE_STORE_NAME);
          }
          var packages = db.createObjectStore(PACKAGE_STORE_NAME);

          if (db.objectStoreNames.contains(METADATA_STORE_NAME)) {
            db.deleteObjectStore(METADATA_STORE_NAME);
          }
          var metadata = db.createObjectStore(METADATA_STORE_NAME);
        };
        openRequest.onsuccess = function (event) {
          var db = event.target.result;
          callback(db);
        };
        openRequest.onerror = function (error) {
          errback(error);
        };
      }

      /* Check if there's a cached package, and if so whether it's the latest available */
      function checkCachedPackage(db, packageName, callback, errback) {
        var transaction = db.transaction([METADATA_STORE_NAME], IDB_RO);
        var metadata = transaction.objectStore(METADATA_STORE_NAME);

        var getRequest = metadata.get('metadata/' + packageName);
        getRequest.onsuccess = function (event) {
          var result = event.target.result;
          if (!result) {
            return callback(false);
          } else {
            return callback(PACKAGE_UUID === result.uuid);
          }
        };
        getRequest.onerror = function (error) {
          errback(error);
        };
      }

      function fetchCachedPackage(db, packageName, callback, errback) {
        var transaction = db.transaction([PACKAGE_STORE_NAME], IDB_RO);
        var packages = transaction.objectStore(PACKAGE_STORE_NAME);

        var getRequest = packages.get('package/' + packageName);
        getRequest.onsuccess = function (event) {
          var result = event.target.result;
          callback(result);
        };
        getRequest.onerror = function (error) {
          errback(error);
        };
      }

      function cacheRemotePackage(
        db,
        packageName,
        packageData,
        packageMeta,
        callback,
        errback,
      ) {
        var transaction_packages = db.transaction([PACKAGE_STORE_NAME], IDB_RW);
        var packages = transaction_packages.objectStore(PACKAGE_STORE_NAME);

        var putPackageRequest = packages.put(
          packageData,
          'package/' + packageName,
        );
        putPackageRequest.onsuccess = function (event) {
          var transaction_metadata = db.transaction(
            [METADATA_STORE_NAME],
            IDB_RW,
          );
          var metadata = transaction_metadata.objectStore(METADATA_STORE_NAME);
          var putMetadataRequest = metadata.put(
            packageMeta,
            'metadata/' + packageName,
          );
          putMetadataRequest.onsuccess = function (event) {
            callback(packageData);
          };
          putMetadataRequest.onerror = function (error) {
            errback(error);
          };
        };
        putPackageRequest.onerror = function (error) {
          errback(error);
        };
      }

      function processPackageData(arrayBuffer) {
        Module.finishedDataFileDownloads++;
        assert(arrayBuffer, 'Loading data file failed.');
        assert(
          arrayBuffer instanceof ArrayBuffer,
          'bad input to processPackageData',
        );
        var byteArray = new Uint8Array(arrayBuffer);
        var curr;

        // copy the entire loaded file into a spot in the heap. Files will refer to slices in that. They cannot be freed though
        // (we may be allocating before malloc is ready, during startup).
        if (Module['SPLIT_MEMORY'])
          Module.printErr(
            'warning: you should run the file packager with --no-heap-copy when SPLIT_MEMORY is used, otherwise copying into the heap may fail due to the splitting',
          );
        var ptr = Module['getMemory'](byteArray.length);
        Module['HEAPU8'].set(byteArray, ptr);
        DataRequest.prototype.byteArray = Module['HEAPU8'].subarray(
          ptr,
          ptr + byteArray.length,
        );

        var files = metadata.files;
        for (i = 0; i < files.length; ++i) {
          DataRequest.prototype.requests[files[i].filename].onload();
        }
        Module['removeRunDependency']('datafile_game.data');
      }
      Module['addRunDependency']('datafile_game.data');

      if (!Module.preloadResults) Module.preloadResults = {};

      function preloadFallback(error) {
        console.error(error);
        console.error('falling back to default preload behavior');
        fetchRemotePackage(
          REMOTE_PACKAGE_NAME,
          REMOTE_PACKAGE_SIZE,
          processPackageData,
          handleError,
        );
      }

      // Standalone (offline) builds embed game.data in the page and hand it over
      // through Emscripten's standard getPreloadedPackage hook, which skips both
      // the network download and the IndexedDB package cache.
      var preloadedPackage =
        typeof Module['getPreloadedPackage'] === 'function'
          ? Module['getPreloadedPackage'](REMOTE_PACKAGE_NAME, REMOTE_PACKAGE_SIZE)
          : null;
      if (preloadedPackage) {
        Module.preloadResults[PACKAGE_NAME] = { fromCache: false };
        processPackageData(preloadedPackage);
      } else openDatabase(function (db) {
        checkCachedPackage(
          db,
          PACKAGE_PATH + PACKAGE_NAME,
          function (useCached) {
            Module.preloadResults[PACKAGE_NAME] = { fromCache: useCached };
            if (
              useCached &&
              !DEBUG_MODE &&
              localStorage.getItem('packageUuid') === PACKAGE_UUID // fix for when game.data is updated, it will force the user to redownload the new package instead of using the cached one
            ) {
              // disabled cached stuff when in debug mode
              console.info('loading ' + PACKAGE_NAME + ' from cache');
              fetchCachedPackage(
                db,
                PACKAGE_PATH + PACKAGE_NAME,
                processPackageData,
                preloadFallback,
              );
            } else {
              console.info('loading ' + PACKAGE_NAME + ' from remote');
              localStorage.setItem('packageUuid', PACKAGE_UUID);
              fetchRemotePackage(
                REMOTE_PACKAGE_NAME,
                REMOTE_PACKAGE_SIZE,
                function (packageData) {
                  cacheRemotePackage(
                    db,
                    PACKAGE_PATH + PACKAGE_NAME,
                    packageData,
                    { uuid: PACKAGE_UUID },
                    processPackageData,
                    function (error) {
                      console.error(error);
                      processPackageData(packageData);
                    },
                  );
                },
                preloadFallback,
              );
            }
          },
          preloadFallback,
        );
      }, preloadFallback);

      if (Module['setStatus']) Module['setStatus']('Downloading...');
    }
    if (Module['calledRun']) {
      runWithFS();
    } else {
      if (!Module['preRun']) Module['preRun'] = [];
      Module['preRun'].push(runWithFS); // FS is not initialized yet, wait for it
    }
  };
  // ignore placeholder (and error) its needed so that it doesnt crash after updating the lua code (gets replaced by setup_loadPackage.py in build.sh)
  loadPackage({"package_uuid":"c6d091c3-d86c-467a-a19a-1eb9160e1b68","remote_package_size":92954509,"files":[{"filename":"/back.lua","crunched":0,"start":0,"end":12555,"audio":false},{"filename":"/blind.lua","crunched":0,"start":12555,"end":40089,"audio":false},{"filename":"/card.lua","crunched":0,"start":40089,"end":282640,"audio":false},{"filename":"/card_character.lua","crunched":0,"start":282640,"end":287998,"audio":false},{"filename":"/cardarea.lua","crunched":0,"start":287998,"end":320080,"audio":false},{"filename":"/challenges.lua","crunched":0,"start":320080,"end":344012,"audio":false},{"filename":"/conf.lua","crunched":0,"start":344012,"end":344296,"audio":false},{"filename":"/engine/animatedsprite.lua","crunched":0,"start":344296,"end":347568,"audio":false},{"filename":"/engine/controller.lua","crunched":0,"start":347568,"end":408222,"audio":false},{"filename":"/engine/event.lua","crunched":0,"start":408222,"end":415256,"audio":false},{"filename":"/engine/http_manager.lua","crunched":0,"start":415256,"end":415926,"audio":false},{"filename":"/engine/moveable.lua","crunched":0,"start":415926,"end":436457,"audio":false},{"filename":"/engine/node.lua","crunched":0,"start":436457,"end":452174,"audio":false},{"filename":"/engine/object.lua","crunched":0,"start":452174,"end":452840,"audio":false},{"filename":"/engine/particles.lua","crunched":0,"start":452840,"end":459435,"audio":false},{"filename":"/engine/profile.lua","crunched":0,"start":459435,"end":464008,"audio":false},{"filename":"/engine/save_manager.lua","crunched":0,"start":464008,"end":467802,"audio":false},{"filename":"/engine/sound_manager.lua","crunched":0,"start":467802,"end":474730,"audio":false},{"filename":"/engine/sprite.lua","crunched":0,"start":474730,"end":482696,"audio":false},{"filename":"/engine/string_packer.lua","crunched":0,"start":482696,"end":485476,"audio":false},{"filename":"/engine/text.lua","crunched":0,"start":485476,"end":500432,"audio":false},{"filename":"/engine/ui.lua","crunched":0,"start":500432,"end":545729,"audio":false},{"filename":"/functions/UI_definitions.lua","crunched":0,"start":545729,"end":902201,"audio":false},{"filename":"/functions/button_callbacks.lua","crunched":0,"start":902201,"end":1020073,"audio":false},{"filename":"/functions/common_events.lua","crunched":0,"start":1020073,"end":1151227,"audio":false},{"filename":"/functions/misc_functions.lua","crunched":0,"start":1151227,"end":1225099,"audio":false},{"filename":"/functions/state_events.lua","crunched":0,"start":1225099,"end":1301255,"audio":false},{"filename":"/functions/test_functions.lua","crunched":0,"start":1301255,"end":1309404,"audio":false},{"filename":"/game.lua","crunched":0,"start":1309404,"end":1548373,"audio":false},{"filename":"/globals.lua","crunched":0,"start":1548373,"end":1565426,"audio":false},{"filename":"/localization/de.lua","crunched":0,"start":1565426,"end":1720107,"audio":false},{"filename":"/localization/en-us.lua","crunched":0,"start":1720107,"end":1866914,"audio":false},{"filename":"/localization/es_419.lua","crunched":0,"start":1866914,"end":2020476,"audio":false},{"filename":"/localization/es_ES.lua","crunched":0,"start":2020476,"end":2174146,"audio":false},{"filename":"/localization/fr.lua","crunched":0,"start":2174146,"end":2331696,"audio":false},{"filename":"/localization/id.lua","crunched":0,"start":2331696,"end":2483353,"audio":false},{"filename":"/localization/it.lua","crunched":0,"start":2483353,"end":2635219,"audio":false},{"filename":"/localization/ja.lua","crunched":0,"start":2635219,"end":2803616,"audio":false},{"filename":"/localization/ko.lua","crunched":0,"start":2803616,"end":2963689,"audio":false},{"filename":"/localization/nl.lua","crunched":0,"start":2963689,"end":3116460,"audio":false},{"filename":"/localization/pl.lua","crunched":0,"start":3116460,"end":3271346,"audio":false},{"filename":"/localization/pt_BR.lua","crunched":0,"start":3271346,"end":3424728,"audio":false},{"filename":"/localization/ru.lua","crunched":0,"start":3424728,"end":3606599,"audio":false},{"filename":"/localization/zh_CN.lua","crunched":0,"start":3606599,"end":3754006,"audio":false},{"filename":"/localization/zh_TW.lua","crunched":0,"start":3754006,"end":3901048,"audio":false},{"filename":"/main.lua","crunched":0,"start":3901048,"end":3917545,"audio":false},{"filename":"/resources/.DS_Store","crunched":0,"start":3917545,"end":3923693,"audio":false},{"filename":"/resources/fonts/GoNotoCJKCore.ttf","crunched":0,"start":3923693,"end":22423665,"audio":false},{"filename":"/resources/fonts/GoNotoCurrent-Bold.ttf","crunched":0,"start":22423665,"end":36957709,"audio":false},{"filename":"/resources/fonts/NotoSans-Bold.ttf","crunched":0,"start":36957709,"end":37540313,"audio":false},{"filename":"/resources/fonts/NotoSansJP-Bold.ttf","crunched":0,"start":37540313,"end":43268141,"audio":false},{"filename":"/resources/fonts/NotoSansKR-Bold.ttf","crunched":0,"start":43268141,"end":49458965,"audio":false},{"filename":"/resources/fonts/NotoSansSC-Bold.ttf","crunched":0,"start":49458965,"end":60009081,"audio":false},{"filename":"/resources/fonts/NotoSansTC-Bold.ttf","crunched":0,"start":60009081,"end":67114393,"audio":false},{"filename":"/resources/fonts/m6x11plus.ttf","crunched":0,"start":67114393,"end":67149458,"audio":false},{"filename":"/resources/gamecontrollerdb.txt","crunched":0,"start":67149458,"end":67547282,"audio":false},{"filename":"/resources/shaders/CRT.fs","crunched":0,"start":67547282,"end":67554552,"audio":false},{"filename":"/resources/shaders/background.fs","crunched":0,"start":67554552,"end":67557072,"audio":false},{"filename":"/resources/shaders/booster.fs","crunched":0,"start":67557072,"end":67562395,"audio":false},{"filename":"/resources/shaders/debuff.fs","crunched":0,"start":67562395,"end":67567559,"audio":false},{"filename":"/resources/shaders/dissolve.fs","crunched":0,"start":67567559,"end":67571828,"audio":false},{"filename":"/resources/shaders/flame.fs","crunched":0,"start":67571828,"end":67574677,"audio":false},{"filename":"/resources/shaders/flash.fs","crunched":0,"start":67574677,"end":67575578,"audio":false},{"filename":"/resources/shaders/foil.fs","crunched":0,"start":67575578,"end":67581513,"audio":false},{"filename":"/resources/shaders/gold_seal.fs","crunched":0,"start":67581513,"end":67582314,"audio":false},{"filename":"/resources/shaders/holo.fs","crunched":0,"start":67582314,"end":67588321,"audio":false},{"filename":"/resources/shaders/hologram.fs","crunched":0,"start":67588321,"end":67594083,"audio":false},{"filename":"/resources/shaders/negative.fs","crunched":0,"start":67594083,"end":67598977,"audio":false},{"filename":"/resources/shaders/negative_shine.fs","crunched":0,"start":67598977,"end":67603887,"audio":false},{"filename":"/resources/shaders/played.fs","crunched":0,"start":67603887,"end":67608677,"audio":false},{"filename":"/resources/shaders/polychrome.fs","crunched":0,"start":67608677,"end":67614503,"audio":false},{"filename":"/resources/shaders/skew.fs","crunched":0,"start":67614503,"end":67615174,"audio":false},{"filename":"/resources/shaders/splash.fs","crunched":0,"start":67615174,"end":67617781,"audio":false},{"filename":"/resources/shaders/vortex.fs","crunched":0,"start":67617781,"end":67618592,"audio":false},{"filename":"/resources/shaders/voucher.fs","crunched":0,"start":67618592,"end":67623421,"audio":false},{"filename":"/resources/sounds/ambientFire1.ogg","crunched":0,"start":67623421,"end":68101752,"audio":true},{"filename":"/resources/sounds/ambientFire2.ogg","crunched":0,"start":68101752,"end":68610249,"audio":true},{"filename":"/resources/sounds/ambientFire3.ogg","crunched":0,"start":68610249,"end":69113806,"audio":true},{"filename":"/resources/sounds/ambientOrgan1.ogg","crunched":0,"start":69113806,"end":69494759,"audio":true},{"filename":"/resources/sounds/button.ogg","crunched":0,"start":69494759,"end":69502892,"audio":true},{"filename":"/resources/sounds/cancel.ogg","crunched":0,"start":69502892,"end":69512972,"audio":true},{"filename":"/resources/sounds/card1.ogg","crunched":0,"start":69512972,"end":69526910,"audio":true},{"filename":"/resources/sounds/card3.ogg","crunched":0,"start":69526910,"end":69538782,"audio":true},{"filename":"/resources/sounds/cardFan2.ogg","crunched":0,"start":69538782,"end":69555251,"audio":true},{"filename":"/resources/sounds/cardSlide1.ogg","crunched":0,"start":69555251,"end":69566179,"audio":true},{"filename":"/resources/sounds/cardSlide2.ogg","crunched":0,"start":69566179,"end":69576062,"audio":true},{"filename":"/resources/sounds/chips1.ogg","crunched":0,"start":69576062,"end":69585046,"audio":true},{"filename":"/resources/sounds/chips2.ogg","crunched":0,"start":69585046,"end":69597163,"audio":true},{"filename":"/resources/sounds/coin1.ogg","crunched":0,"start":69597163,"end":69608472,"audio":true},{"filename":"/resources/sounds/coin2.ogg","crunched":0,"start":69608472,"end":69618198,"audio":true},{"filename":"/resources/sounds/coin3.ogg","crunched":0,"start":69618198,"end":69629861,"audio":true},{"filename":"/resources/sounds/coin4.ogg","crunched":0,"start":69629861,"end":69640386,"audio":true},{"filename":"/resources/sounds/coin5.ogg","crunched":0,"start":69640386,"end":69653488,"audio":true},{"filename":"/resources/sounds/coin6.ogg","crunched":0,"start":69653488,"end":69671539,"audio":true},{"filename":"/resources/sounds/coin7.ogg","crunched":0,"start":69671539,"end":69682854,"audio":true},{"filename":"/resources/sounds/crumple1.ogg","crunched":0,"start":69682854,"end":69697038,"audio":true},{"filename":"/resources/sounds/crumple2.ogg","crunched":0,"start":69697038,"end":69711374,"audio":true},{"filename":"/resources/sounds/crumple3.ogg","crunched":0,"start":69711374,"end":69724658,"audio":true},{"filename":"/resources/sounds/crumple4.ogg","crunched":0,"start":69724658,"end":69737790,"audio":true},{"filename":"/resources/sounds/crumple5.ogg","crunched":0,"start":69737790,"end":69751596,"audio":true},{"filename":"/resources/sounds/crumpleLong1.ogg","crunched":0,"start":69751596,"end":69802734,"audio":true},{"filename":"/resources/sounds/crumpleLong2.ogg","crunched":0,"start":69802734,"end":69857476,"audio":true},{"filename":"/resources/sounds/explosion1.ogg","crunched":0,"start":69857476,"end":69905902,"audio":true},{"filename":"/resources/sounds/explosion_buildup1.ogg","crunched":0,"start":69905902,"end":69937753,"audio":true},{"filename":"/resources/sounds/explosion_release1.ogg","crunched":0,"start":69937753,"end":69969751,"audio":true},{"filename":"/resources/sounds/foil1.ogg","crunched":0,"start":69969751,"end":69978517,"audio":true},{"filename":"/resources/sounds/foil2.ogg","crunched":0,"start":69978517,"end":69988059,"audio":true},{"filename":"/resources/sounds/generic1.ogg","crunched":0,"start":69988059,"end":69995194,"audio":true},{"filename":"/resources/sounds/glass1.ogg","crunched":0,"start":69995194,"end":70012148,"audio":true},{"filename":"/resources/sounds/glass2.ogg","crunched":0,"start":70012148,"end":70028945,"audio":true},{"filename":"/resources/sounds/glass3.ogg","crunched":0,"start":70028945,"end":70045517,"audio":true},{"filename":"/resources/sounds/glass4.ogg","crunched":0,"start":70045517,"end":70063021,"audio":true},{"filename":"/resources/sounds/glass5.ogg","crunched":0,"start":70063021,"end":70080156,"audio":true},{"filename":"/resources/sounds/glass6.ogg","crunched":0,"start":70080156,"end":70098201,"audio":true},{"filename":"/resources/sounds/gold_seal.ogg","crunched":0,"start":70098201,"end":70111485,"audio":true},{"filename":"/resources/sounds/gong.ogg","crunched":0,"start":70111485,"end":70129630,"audio":true},{"filename":"/resources/sounds/highlight1.ogg","crunched":0,"start":70129630,"end":70136817,"audio":true},{"filename":"/resources/sounds/highlight2.ogg","crunched":0,"start":70136817,"end":70150201,"audio":true},{"filename":"/resources/sounds/holo1.ogg","crunched":0,"start":70150201,"end":70162756,"audio":true},{"filename":"/resources/sounds/introPad1.ogg","crunched":0,"start":70162756,"end":70496774,"audio":true},{"filename":"/resources/sounds/magic_crumple.ogg","crunched":0,"start":70496774,"end":70582903,"audio":true},{"filename":"/resources/sounds/magic_crumple2.ogg","crunched":0,"start":70582903,"end":70618233,"audio":true},{"filename":"/resources/sounds/magic_crumple3.ogg","crunched":0,"start":70618233,"end":70642663,"audio":true},{"filename":"/resources/sounds/multhit1.ogg","crunched":0,"start":70642663,"end":70654745,"audio":true},{"filename":"/resources/sounds/multhit2.ogg","crunched":0,"start":70654745,"end":70669697,"audio":true},{"filename":"/resources/sounds/music1.ogg","crunched":0,"start":70669697,"end":73608439,"audio":true},{"filename":"/resources/sounds/music2.ogg","crunched":0,"start":73608439,"end":76223708,"audio":true},{"filename":"/resources/sounds/music3.ogg","crunched":0,"start":76223708,"end":78734766,"audio":true},{"filename":"/resources/sounds/music4.ogg","crunched":0,"start":78734766,"end":81543163,"audio":true},{"filename":"/resources/sounds/music5.ogg","crunched":0,"start":81543163,"end":84388991,"audio":true},{"filename":"/resources/sounds/negative.ogg","crunched":0,"start":84388991,"end":84402189,"audio":true},{"filename":"/resources/sounds/other1.ogg","crunched":0,"start":84402189,"end":84414337,"audio":true},{"filename":"/resources/sounds/paper1.ogg","crunched":0,"start":84414337,"end":84419609,"audio":true},{"filename":"/resources/sounds/polychrome1.ogg","crunched":0,"start":84419609,"end":84449630,"audio":true},{"filename":"/resources/sounds/slice1.ogg","crunched":0,"start":84449630,"end":84458127,"audio":true},{"filename":"/resources/sounds/splash_buildup.ogg","crunched":0,"start":84458127,"end":84797686,"audio":true},{"filename":"/resources/sounds/tarot1.ogg","crunched":0,"start":84797686,"end":84806807,"audio":true},{"filename":"/resources/sounds/tarot2.ogg","crunched":0,"start":84806807,"end":84817629,"audio":true},{"filename":"/resources/sounds/timpani.ogg","crunched":0,"start":84817629,"end":84831820,"audio":true},{"filename":"/resources/sounds/voice1.ogg","crunched":0,"start":84831820,"end":84838904,"audio":true},{"filename":"/resources/sounds/voice10.ogg","crunched":0,"start":84838904,"end":84845995,"audio":true},{"filename":"/resources/sounds/voice11.ogg","crunched":0,"start":84845995,"end":84852984,"audio":true},{"filename":"/resources/sounds/voice2.ogg","crunched":0,"start":84852984,"end":84860004,"audio":true},{"filename":"/resources/sounds/voice3.ogg","crunched":0,"start":84860004,"end":84867103,"audio":true},{"filename":"/resources/sounds/voice4.ogg","crunched":0,"start":84867103,"end":84874466,"audio":true},{"filename":"/resources/sounds/voice5.ogg","crunched":0,"start":84874466,"end":84881661,"audio":true},{"filename":"/resources/sounds/voice6.ogg","crunched":0,"start":84881661,"end":84888780,"audio":true},{"filename":"/resources/sounds/voice7.ogg","crunched":0,"start":84888780,"end":84895841,"audio":true},{"filename":"/resources/sounds/voice8.ogg","crunched":0,"start":84895841,"end":84903005,"audio":true},{"filename":"/resources/sounds/voice9.ogg","crunched":0,"start":84903005,"end":84910171,"audio":true},{"filename":"/resources/sounds/whoosh.ogg","crunched":0,"start":84910171,"end":84920083,"audio":true},{"filename":"/resources/sounds/whoosh1.ogg","crunched":0,"start":84920083,"end":84932985,"audio":true},{"filename":"/resources/sounds/whoosh2.ogg","crunched":0,"start":84932985,"end":84945833,"audio":true},{"filename":"/resources/sounds/whoosh_long.ogg","crunched":0,"start":84945833,"end":85060014,"audio":true},{"filename":"/resources/sounds/win.ogg","crunched":0,"start":85060014,"end":85096580,"audio":true},{"filename":"/resources/textures/1x/8BitDeck.png","crunched":0,"start":85096580,"end":85157719,"audio":false},{"filename":"/resources/textures/1x/8BitDeck_opt2.png","crunched":0,"start":85157719,"end":85230254,"audio":false},{"filename":"/resources/textures/1x/BlindChips.png","crunched":0,"start":85230254,"end":85410129,"audio":false},{"filename":"/resources/textures/1x/Enhancers.png","crunched":0,"start":85410129,"end":85489480,"audio":false},{"filename":"/resources/textures/1x/Jokers.png","crunched":0,"start":85489480,"end":86154731,"audio":false},{"filename":"/resources/textures/1x/ShopSignAnimation.png","crunched":0,"start":86154731,"end":86168887,"audio":false},{"filename":"/resources/textures/1x/Tarots.png","crunched":0,"start":86168887,"end":86300559,"audio":false},{"filename":"/resources/textures/1x/Vouchers.png","crunched":0,"start":86300559,"end":86394303,"audio":false},{"filename":"/resources/textures/1x/balatro.png","crunched":0,"start":86394303,"end":86437841,"audio":false},{"filename":"/resources/textures/1x/balatro_alt.png","crunched":0,"start":86437841,"end":86472661,"audio":false},{"filename":"/resources/textures/1x/boosters.png","crunched":0,"start":86472661,"end":86672458,"audio":false},{"filename":"/resources/textures/1x/chips.png","crunched":0,"start":86672458,"end":86679697,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_AC_1.png","crunched":0,"start":86679697,"end":86688525,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_AC_2.png","crunched":0,"start":86688525,"end":86697351,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_AU_1.png","crunched":0,"start":86697351,"end":86704710,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_AU_2.png","crunched":0,"start":86704710,"end":86713848,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_BUG_1.png","crunched":0,"start":86713848,"end":86724180,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_BUG_2.png","crunched":0,"start":86724180,"end":86735745,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_C7_1.png","crunched":0,"start":86735745,"end":86745047,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_C7_2.png","crunched":0,"start":86745047,"end":86754325,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CL_1.png","crunched":0,"start":86754325,"end":86763645,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CL_2.png","crunched":0,"start":86763645,"end":86772433,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CR_1.png","crunched":0,"start":86772433,"end":86781167,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CR_2.png","crunched":0,"start":86781167,"end":86790576,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CYP_1.png","crunched":0,"start":86790576,"end":86799335,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_CYP_2.png","crunched":0,"start":86799335,"end":86808112,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_D2_1.png","crunched":0,"start":86808112,"end":86816841,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_D2_2.png","crunched":0,"start":86816841,"end":86825625,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DBD_1.png","crunched":0,"start":86825625,"end":86834751,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DBD_2.png","crunched":0,"start":86834751,"end":86844123,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DS_1.png","crunched":0,"start":86844123,"end":86852018,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DS_2.png","crunched":0,"start":86852018,"end":86859938,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DTD_1.png","crunched":0,"start":86859938,"end":86867968,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_DTD_2.png","crunched":0,"start":86867968,"end":86876100,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_EG_1.png","crunched":0,"start":86876100,"end":86881943,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_EG_2.png","crunched":0,"start":86881943,"end":86888033,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_FO_1.png","crunched":0,"start":86888033,"end":86897359,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_FO_2.png","crunched":0,"start":86897359,"end":86907000,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_PC_1.png","crunched":0,"start":86907000,"end":86915152,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_PC_2.png","crunched":0,"start":86915152,"end":86923624,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_R_1.png","crunched":0,"start":86923624,"end":86934991,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_R_2.png","crunched":0,"start":86934991,"end":86946977,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_SK_1.png","crunched":0,"start":86946977,"end":86957442,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_SK_2.png","crunched":0,"start":86957442,"end":86967789,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_STP_1.png","crunched":0,"start":86967789,"end":86976394,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_STP_2.png","crunched":0,"start":86976394,"end":86985003,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_STS_1.png","crunched":0,"start":86985003,"end":86994462,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_STS_2.png","crunched":0,"start":86994462,"end":87004633,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_SV_1.png","crunched":0,"start":87004633,"end":87014247,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_SV_2.png","crunched":0,"start":87014247,"end":87024494,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_TBoI_1.png","crunched":0,"start":87024494,"end":87032572,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_TBoI_2.png","crunched":0,"start":87032572,"end":87040311,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_TW_1.png","crunched":0,"start":87040311,"end":87049520,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_TW_2.png","crunched":0,"start":87049520,"end":87058605,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_VS_1.png","crunched":0,"start":87058605,"end":87066067,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_VS_2.png","crunched":0,"start":87066067,"end":87075219,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_WF_1.png","crunched":0,"start":87075219,"end":87083827,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_WF_2.png","crunched":0,"start":87083827,"end":87093975,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_XR_1.png","crunched":0,"start":87093975,"end":87103784,"audio":false},{"filename":"/resources/textures/1x/collabs/collab_XR_2.png","crunched":0,"start":87103784,"end":87113524,"audio":false},{"filename":"/resources/textures/1x/gamepad_ui.png","crunched":0,"start":87113524,"end":87154641,"audio":false},{"filename":"/resources/textures/1x/icons.png","crunched":0,"start":87154641,"end":87168153,"audio":false},{"filename":"/resources/textures/1x/localthunk-logo.png","crunched":0,"start":87168153,"end":87325973,"audio":false},{"filename":"/resources/textures/1x/playstack-logo.png","crunched":0,"start":87325973,"end":87499760,"audio":false},{"filename":"/resources/textures/1x/stickers.png","crunched":0,"start":87499760,"end":87509235,"audio":false},{"filename":"/resources/textures/1x/tags.png","crunched":0,"start":87509235,"end":87520028,"audio":false},{"filename":"/resources/textures/1x/ui_assets.png","crunched":0,"start":87520028,"end":87521623,"audio":false},{"filename":"/resources/textures/1x/ui_assets_opt2.png","crunched":0,"start":87521623,"end":87523203,"audio":false},{"filename":"/resources/textures/2x/8BitDeck.png","crunched":0,"start":87523203,"end":87683341,"audio":false},{"filename":"/resources/textures/2x/8BitDeck_opt2.png","crunched":0,"start":87683341,"end":87853002,"audio":false},{"filename":"/resources/textures/2x/BlindChips.png","crunched":0,"start":87853002,"end":88356168,"audio":false},{"filename":"/resources/textures/2x/Enhancers.png","crunched":0,"start":88356168,"end":88503210,"audio":false},{"filename":"/resources/textures/2x/Jokers.png","crunched":0,"start":88503210,"end":89894324,"audio":false},{"filename":"/resources/textures/2x/ShopSignAnimation.png","crunched":0,"start":89894324,"end":89930143,"audio":false},{"filename":"/resources/textures/2x/Tarots.png","crunched":0,"start":89930143,"end":90215450,"audio":false},{"filename":"/resources/textures/2x/Vouchers.png","crunched":0,"start":90215450,"end":90431454,"audio":false},{"filename":"/resources/textures/2x/balatro.png","crunched":0,"start":90431454,"end":90509269,"audio":false},{"filename":"/resources/textures/2x/balatro_alt.png","crunched":0,"start":90509269,"end":90576175,"audio":false},{"filename":"/resources/textures/2x/boosters.png","crunched":0,"start":90576175,"end":90911374,"audio":false},{"filename":"/resources/textures/2x/chips.png","crunched":0,"start":90911374,"end":90925040,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_AC_1.png","crunched":0,"start":90925040,"end":90942355,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_AC_2.png","crunched":0,"start":90942355,"end":90959707,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_AU_1.png","crunched":0,"start":90959707,"end":90975399,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_AU_2.png","crunched":0,"start":90975399,"end":90992556,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_BUG_1.png","crunched":0,"start":90992556,"end":91011530,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_BUG_2.png","crunched":0,"start":91011530,"end":91031691,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_C7_1.png","crunched":0,"start":91031691,"end":91049140,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_C7_2.png","crunched":0,"start":91049140,"end":91066878,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CL_1.png","crunched":0,"start":91066878,"end":91084798,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CL_2.png","crunched":0,"start":91084798,"end":91101829,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CR_1.png","crunched":0,"start":91101829,"end":91118686,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CR_2.png","crunched":0,"start":91118686,"end":91136137,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CYP_1.png","crunched":0,"start":91136137,"end":91154043,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_CYP_2.png","crunched":0,"start":91154043,"end":91171892,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_D2_1.png","crunched":0,"start":91171892,"end":91188796,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_D2_2.png","crunched":0,"start":91188796,"end":91205754,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DBD_1.png","crunched":0,"start":91205754,"end":91223355,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DBD_2.png","crunched":0,"start":91223355,"end":91241161,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DS_1.png","crunched":0,"start":91241161,"end":91257776,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DS_2.png","crunched":0,"start":91257776,"end":91274418,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DTD_1.png","crunched":0,"start":91274418,"end":91290033,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_DTD_2.png","crunched":0,"start":91290033,"end":91305805,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_EG_1.png","crunched":0,"start":91305805,"end":91319296,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_EG_2.png","crunched":0,"start":91319296,"end":91333134,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_FO_1.png","crunched":0,"start":91333134,"end":91351033,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_FO_2.png","crunched":0,"start":91351033,"end":91369371,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_PC_1.png","crunched":0,"start":91369371,"end":91386391,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_PC_2.png","crunched":0,"start":91386391,"end":91403434,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_R_1.png","crunched":0,"start":91403434,"end":91424042,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_R_2.png","crunched":0,"start":91424042,"end":91445854,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_SK_1.png","crunched":0,"start":91445854,"end":91465468,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_SK_2.png","crunched":0,"start":91465468,"end":91484138,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_STP_1.png","crunched":0,"start":91484138,"end":91501097,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_STP_2.png","crunched":0,"start":91501097,"end":91518094,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_STS_1.png","crunched":0,"start":91518094,"end":91536148,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_STS_2.png","crunched":0,"start":91536148,"end":91555436,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_SV_1.png","crunched":0,"start":91555436,"end":91573068,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_SV_2.png","crunched":0,"start":91573068,"end":91591340,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_TBoI_1.png","crunched":0,"start":91591340,"end":91607746,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_TBoI_2.png","crunched":0,"start":91607746,"end":91624130,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_TW_1.png","crunched":0,"start":91624130,"end":91641342,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_TW_2.png","crunched":0,"start":91641342,"end":91658534,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_VS_1.png","crunched":0,"start":91658534,"end":91674073,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_VS_2.png","crunched":0,"start":91674073,"end":91691295,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_WF_1.png","crunched":0,"start":91691295,"end":91708830,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_WF_2.png","crunched":0,"start":91708830,"end":91727773,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_XR_1.png","crunched":0,"start":91727773,"end":91746411,"audio":false},{"filename":"/resources/textures/2x/collabs/collab_XR_2.png","crunched":0,"start":91746411,"end":91764129,"audio":false},{"filename":"/resources/textures/2x/gamepad_ui.png","crunched":0,"start":91764129,"end":91881948,"audio":false},{"filename":"/resources/textures/2x/icons.png","crunched":0,"start":91881948,"end":91914221,"audio":false},{"filename":"/resources/textures/2x/localthunk-logo.png","crunched":0,"start":91914221,"end":92414971,"audio":false},{"filename":"/resources/textures/2x/playstack-logo.png","crunched":0,"start":92414971,"end":92873555,"audio":false},{"filename":"/resources/textures/2x/stickers.png","crunched":0,"start":92873555,"end":92901513,"audio":false},{"filename":"/resources/textures/2x/tags.png","crunched":0,"start":92901513,"end":92921986,"audio":false},{"filename":"/resources/textures/2x/ui_assets.png","crunched":0,"start":92921986,"end":92925421,"audio":false},{"filename":"/resources/textures/2x/ui_assets_opt2.png","crunched":0,"start":92925421,"end":92928856,"audio":false},{"filename":"/resources/textures/README.txt","crunched":0,"start":92928856,"end":92929285,"audio":false},{"filename":"/tag.lua","crunched":0,"start":92929285,"end":92954424,"audio":false},{"filename":"/version.jkr","crunched":0,"start":92954424,"end":92954509,"audio":false}]});
})();
