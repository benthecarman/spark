import { describe, expect, it } from "@jest/globals";
import { secp256k1 } from "@noble/curves/secp256k1";
import { bytesToHex, hexToBytes } from "@noble/curves/utils";
import { sha256 } from "@noble/hashes/sha2";
import { Address, OutScript, Transaction } from "@scure/btc-signer";

import { getP2TRScriptFromPublicKey } from "../utils/bitcoin.js";
import {
  createLightningHTLCTransaction,
  createReceiverSpendTx,
  createSenderSpendTx,
} from "../utils/htlc-transactions.js";
import { getNetwork, Network } from "../utils/network.js";

function randomKeypair() {
  const privateKey = secp256k1.utils.randomSecretKey();
  const publicKey = secp256k1.getPublicKey(privateKey);
  return { privateKey, publicKey };
}

function buildHtlcTx({
  receiverPubkey,
  senderPubkey,
  paymentHash,
}: {
  receiverPubkey: Uint8Array;
  senderPubkey: Uint8Array;
  paymentHash: Uint8Array;
}) {
  const network = getNetwork(Network.LOCAL);

  const nodeTx = new Transaction({
    version: 3,
    allowUnknownOutputs: true,
  });
  nodeTx.addInput({ txid: "00".repeat(32), index: 0 });
  nodeTx.addOutput({
    script: getP2TRScriptFromPublicKey(
      secp256k1.getPublicKey(secp256k1.utils.randomSecretKey()),
      Network.LOCAL,
    ),
    amount: 100_000n,
  });

  return createLightningHTLCTransaction({
    nodeTx,
    vout: 0,
    sequence: 0,
    hash: paymentHash,
    hashLockDestinationPubkey: receiverPubkey,
    sequenceLockDestinationPubkey: senderPubkey,
    applyFee: true,
    network,
  });
}

describe("createLightningHTLCTransaction", () => {
  it("builds the SDK 0.32 BOLT 3 HTLC output script", () => {
    const network = getNetwork(Network.LOCAL);
    const nodeTx = new Transaction({
      version: 3,
      allowUnknownOutputs: true,
    });
    nodeTx.addInput({ txid: "00".repeat(32), index: 0 });
    nodeTx.addOutput({
      script: getP2TRScriptFromPublicKey(
        secp256k1.getPublicKey(secp256k1.utils.randomSecretKey()),
        Network.LOCAL,
      ),
      amount: 100_000n,
    });

    const htlcTx = createLightningHTLCTransaction({
      nodeTx,
      vout: 0,
      sequence: 0,
      hash: hexToBytes(
        "02d3bb7a73d1cbdf5193f69bfdac92143703b4e90d7e993dd5644bdda1c0bde1",
      ),
      hashLockDestinationPubkey: hexToBytes(
        "0247997a5c32ccf934257a675c306bf6ec37019358240156628af62baad7066a83",
      ),
      sequenceLockDestinationPubkey: hexToBytes(
        "03b66b574670a7b6bea89c0548903f70a6f059fd9abe737dc4c5aafe14a127408f",
      ),
      applyFee: false,
      network,
    });

    const expectedScript = OutScript.encode(
      Address(network).decode(
        "bcrt1pfsk9gy3kmmmq2wnyk5jvy72szlnyh3t5gqh4pdkly6tn9gem3x5syhshne",
      ),
    );
    expect(bytesToHex(htlcTx.getOutput(0).script!)).toBe(
      bytesToHex(expectedScript),
    );
  });
});

describe("createReceiverSpendTx", () => {
  it("pays the receiver hash-lock key, not the sender sequence-lock key", () => {
    const receiver = randomKeypair();
    const sender = randomKeypair();
    const preimage = new Uint8Array(32);
    preimage[0] = 0x11;
    const paymentHash = sha256(preimage);

    const htlcTx = buildHtlcTx({
      receiverPubkey: receiver.publicKey,
      senderPubkey: sender.publicKey,
      paymentHash,
    });

    const { spendTx } = createReceiverSpendTx({
      htlcTx,
      network: getNetwork(Network.LOCAL),
      hash: paymentHash,
      hashLockDestinationPubkey: receiver.publicKey,
      sequenceLockDestinationPubkey: sender.publicKey,
      fee: 1_000,
    });

    const output = spendTx.getOutput(0);
    const receiverScript = getP2TRScriptFromPublicKey(
      receiver.publicKey,
      Network.LOCAL,
    );
    const senderScript = getP2TRScriptFromPublicKey(
      sender.publicKey,
      Network.LOCAL,
    );

    expect(bytesToHex(output.script!)).toBe(bytesToHex(receiverScript));
    expect(bytesToHex(output.script!)).not.toBe(bytesToHex(senderScript));
  });
});

describe("createSenderSpendTx", () => {
  it("pays the sender sequence-lock key, not the receiver hash-lock key", () => {
    const receiver = randomKeypair();
    const sender = randomKeypair();
    const preimage = new Uint8Array(32);
    preimage[0] = 0x22;
    const paymentHash = sha256(preimage);

    const htlcTx = buildHtlcTx({
      receiverPubkey: receiver.publicKey,
      senderPubkey: sender.publicKey,
      paymentHash,
    });

    const { senderSpendTx } = createSenderSpendTx({
      htlcTx,
      network: getNetwork(Network.LOCAL),
      hash: paymentHash,
      hashLockDestinationPubkey: receiver.publicKey,
      sequenceLockDestinationPubkey: sender.publicKey,
      fee: 1_000,
    });

    const output = senderSpendTx.getOutput(0);
    const senderScript = getP2TRScriptFromPublicKey(
      sender.publicKey,
      Network.LOCAL,
    );
    const receiverScript = getP2TRScriptFromPublicKey(
      receiver.publicKey,
      Network.LOCAL,
    );

    expect(bytesToHex(output.script!)).toBe(bytesToHex(senderScript));
    expect(bytesToHex(output.script!)).not.toBe(bytesToHex(receiverScript));
  });
});
