import React, { useContext } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ThemeProvider, ThemeContext } from './ThemeProvider';
import { DEFAULT_PRESET } from './presets';
import { buildSemanticTokens } from '../tokens/brand';
import { GLOBAL_TOKENS } from '../tokens/global';

describe('ThemeProvider integration', () => {
  it('ensures semantic (brand) gray scales override global primitives', () => {
    let capturedEmitted: any;
    
    function Spy() {
      const ctx = useContext(ThemeContext);
      capturedEmitted = ctx?.emitted;
      return null;
    }

    // Render the ThemeProvider to evaluate all useMemo layer merges
    renderToString(
      <ThemeProvider>
        <Spy />
      </ThemeProvider>
    );

    // Reconstruct what the semantic layer alone would generate for the default preset
    const pureSemanticLayer = buildSemanticTokens(DEFAULT_PRESET);
    const semanticGray1Def = pureSemanticLayer.tokens.find(t => t.path === 'gray.1');
    const expectedLightGray1 = semanticGray1Def?.modes?.light;

    // Grab what the global layer defines for gray.1
    const globalGray1Def = GLOBAL_TOKENS.tokens.find(t => t.path === 'gray.1');
    const globalLightGray1 = globalGray1Def?.modes?.light;

    // Verify the two scales actually differ (to prove the test is meaningful)
    expect(expectedLightGray1).toBeDefined();
    expect(globalLightGray1).toBeDefined();
    expect(expectedLightGray1).not.toEqual(globalLightGray1);

    // The ThemeProvider's emitted CSS vars should reflect the semantic override, NOT the global primitive.
    expect(capturedEmitted.light['--ev-gray-1']).toEqual(expectedLightGray1);
  });
});
