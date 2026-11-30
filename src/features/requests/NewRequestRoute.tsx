import { useSearchParams } from 'react-router-dom';
import { RequestLocationChooser } from './components/RequestLocationChooser';

/**
 * "New request". With a collection in the address, the tab host opens a draft there and this
 * renders nothing. With no place chosen, the user picks one first.
 */
export function NewRequestRoute() {
  const [params] = useSearchParams();
  return params.get('collectionId') ? null : <RequestLocationChooser />;
}
