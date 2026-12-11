#!/bin/sh
# One-off setup for the local Besu network: generates the genesis file and the four validator
# keys on first start, so no node key is ever committed to git. Later starts keep the files.
# Runs inside the Besu image (see docker-compose.yml); delete the volume to start over.
set -eu

OUTPUT=/besu-data
SUBNET_PREFIX=172.29.0.1  # node N listens on 172.29.0.1N (docker-compose.yml)
P2P_PORT=30303

if [ -f "$OUTPUT/genesis.json" ]; then
  echo "Besu network files already exist; keeping them."
  exit 0
fi

besu operator generate-blockchain-config \
  --config-file=/besu-config/qbft-config.json \
  --to=/tmp/network \
  --private-key-file-name=key

# Each validator gets its own directory, and every node learns the others from static-nodes.json.
node=1
enodes=""
for keys in /tmp/network/keys/*; do
  mkdir -p "$OUTPUT/node-$node"
  cp "$keys/key" "$keys/key.pub" "$OUTPUT/node-$node/"
  public_key=$(sed 's/^0x//' "$keys/key.pub")
  enodes="$enodes\"enode://$public_key@$SUBNET_PREFIX$node:$P2P_PORT\","
  node=$((node + 1))
done
printf '[%s]\n' "${enodes%,}" > "$OUTPUT/static-nodes.json"
cp /tmp/network/genesis.json "$OUTPUT/genesis.json"
chown -R besu:besu "$OUTPUT"
echo "Generated a genesis file and $((node - 1)) validator keys."
