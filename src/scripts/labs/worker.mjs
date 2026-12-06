import {compareTrials} from './maze.mjs';
import {planning} from './search-models.mjs';

self.onmessage = ({data}) => {
  try {
    const started = performance.now();
    const result = data.type === 'planning' ? planning(data.input) : compareTrials(data.input);
    self.postMessage({result, elapsed:performance.now() - started});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
