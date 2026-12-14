// بيحمّل كل ملفات التيست وبعدين يشغّلها
var h = require('./test-helpers.js');

require('./unit.test.js');
require('./integration.test.js');
require('./system.test.js');

h.run();
