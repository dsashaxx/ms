import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export default function useNetwork() {
  const [network, setNetwork] = useState({
    isConnected: true,
    isInternetReachable: true,
    isOffline: false,
    connectionType: null,
    isChecking: true,
  });

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const isConnected = Boolean(state.isConnected);

      /*
       * isInternetReachable иногда сначала равен null,
       * пока библиотека проверяет наличие интернета.
       */
      const isInternetReachable =
        state.isInternetReachable !== false;

      const isOffline =
        !isConnected || state.isInternetReachable === false;

      setNetwork({
        isConnected,
        isInternetReachable,
        isOffline,
        connectionType: state.type,
        isChecking: false,
      });
    });

    return () => {
      unsubscribe();
    };
  }, []);

  async function refreshNetworkState() {
    const state = await NetInfo.fetch();

    const isConnected = Boolean(state.isConnected);
    const isInternetReachable =
      state.isInternetReachable !== false;

    const isOffline =
      !isConnected || state.isInternetReachable === false;

    const updatedNetwork = {
      isConnected,
      isInternetReachable,
      isOffline,
      connectionType: state.type,
      isChecking: false,
    };

    setNetwork(updatedNetwork);

    return updatedNetwork;
  }

  return {
    ...network,
    refreshNetworkState,
  };
}