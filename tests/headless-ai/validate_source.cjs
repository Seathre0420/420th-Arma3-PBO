// Source contracts and a model of the ownership cases. No Arma runtime required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../../Apex_framework.terrain/code/functions', 'fn_' + name + '.sqf'), 'utf8');
const ai = read('AI');
const intel = read('serverAIIntelDelta');
const rx = read('remoteExec').split('if (_case isEqualTo 98) then {')[1].split('if (_case isEqualTo 99)')[0];

// The server resolves ownership and validates it before updating any counters.
const guard = intel.split('private _rateLimited')[0];
for (const required of [
  'private _owner = groupOwner _reportingGroup',
  'isRemoteExecuted || {_sender > 2} || {_owner > 2}',
  '_owner <= 2', '_sender isNotEqualTo 0 && {_sender isNotEqualTo _owner}',
  "_owner in (missionNamespace getVariable ['QS_headlessClients',[]])",
  "(entities 'HeadlessClient_F') findIf {isPlayer _x && {owner _x isEqualTo _owner}}"
]) assert(guard.includes(required), required);
assert(intel.includes('private _senderKey = str (if (_sender isEqualTo 0) then {_owner} else {_sender})'));
assert(intel.includes('(_rateState # 1) > 64'));

// The flag is an appended field, preserving the original seven transfer fields.
const fields = [...ai.matchAll(/_unitData pushBack (.+);/g)].map(m => m[1]);
assert.equal(fields.length, 8);
assert.equal(fields[7], "(_unit getVariable ['QS_AI_UNIT_enabled',FALSE])");
const receive = ai.split('_groupEventLocalHC = {')[1].split('_agentEventLocalHC = {')[0];
assert.equal(receive.match(/_unitData params \[(.+)\];/)[1].split(',')[7], "'_behaviorEnabled'");
assert(receive.includes("_unit setVariable ['QS_AI_UNIT_enabled',_behaviorEnabled,FALSE]"));
assert(receive.includes("_unit setVariable ['QS_AI_UNIT',FALSE,FALSE]"));
assert(rx.includes("_x setVariable ['QS_AI_UNIT_enabled',_x getVariable ['QS_AI_UNIT_enabled',FALSE],_claimedOwner]"));
assert(rx.includes('forEach (units _grp)'));
assert(rx.includes('_claimedOwner <= 2'));

const filter = "allPlayers - (entities 'HeadlessClient_F')";
assert.equal(ai.split('_QS_allPlayers = ' + filter + ';').length - 1, 2);
assert(!/\ballPlayers inAreaArray|\[_empty,allPlayers\]/.test(ai));
for (const name of ['AIHandleGroup', 'aoEnemyReinforce', 'aoPrepare', 'aoDefend', 'enemyCAS',
  'gridDefend', 'gridEnemy', 'gridPrepare', 'gridSpawnAttack', 'gridSpawnPatrol', 'sc',
  'scEnemy', 'scSpawnGroup', 'scSpawnLandVehicle', 'scSpawnHeli', 'scSpawnUAV', 'spawnViperTeam']) {
  const script = read(name);
  assert(script.includes(filter), name);
  assert(!/\bcount allPlayers\b|= allPlayers;/.test(script), name);
}

// Reference scenarios for masked and explicit senders, including stale registration.
function rateKey(sender, owner, registered, live) {
  if (owner <= 2 || (sender !== 0 && sender !== owner) ||
      !registered.includes(owner) || !live.includes(owner)) return null;
  return sender || owner;
}
for (let n = 0; n <= 4; n++) {
  const ids = Array.from({length:n}, (_, i) => 10 + i);
  assert.deepEqual(ids.map(id => rateKey(0, id, ids, ids)), ids);
  assert.equal(rateKey(0, 2, ids, ids), null);
  for (const id of ids) {
    assert.equal(rateKey(id, id, ids, ids), id);
    assert.equal(rateKey(99, id, ids, ids), null);
    const reconnected = ids.map(x => x === id ? 50 : x);
    assert.equal(rateKey(0, id, ids, reconnected), null);
    assert.equal(rateKey(0, 50, ids, reconnected), null);
    assert.equal(rateKey(0, 50, reconnected, reconnected), 50);
  }
}
console.log('PASS: HC intel, transfer payload, join sync, human population and ownership model');
