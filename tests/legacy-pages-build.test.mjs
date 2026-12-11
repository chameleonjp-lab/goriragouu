import test from 'node:test';
import assert from 'node:assert/strict';
import {branchBuildState} from '../tools/verify-legacy-pages.mjs';
test('branch publishing requires a successful build for the exact main revision',()=>{
 assert.equal(branchBuildState([{commit:'old',status:'built'}],'head'),'waiting');
 assert.equal(branchBuildState([{commit:'head',status:'queued'}],'head'),'waiting');
 assert.equal(branchBuildState([{commit:'head',status:'errored'},{commit:'head',status:'built'}],'head'),'failed');
 assert.equal(branchBuildState([{commit:'head',status:'built'}],'head'),'ready');
});
