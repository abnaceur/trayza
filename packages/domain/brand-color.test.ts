import test from 'node:test';
import assert from 'node:assert/strict';
import {readableAccent} from '../../apps/backend/packages/api/src/lib/brand-color.ts';
test('brand accents stay readable on white, canvas and tinted surfaces',()=>{for(const c of ['#97452d','#285979','#000000'])assert.equal(readableAccent(c),true);for(const c of ['#ffffff','#767676','#eeeeee','url(https://example.test)','red'])assert.equal(readableAccent(c),false);});
