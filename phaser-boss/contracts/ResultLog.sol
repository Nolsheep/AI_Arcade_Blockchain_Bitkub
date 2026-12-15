// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// บันทึกผลการแข่งแบบฟรี/ไม่มีมูลค่า: เก็บแค่ digest + ผลแพ้ชนะ ไม่มีการจ่ายเงิน ไม่มีโทเค็น ไม่มีการสุ่ม
contract ResultLog {
    event Result(address indexed player, bytes32 digest, bool won, uint32 score, uint64 at);
    mapping(address => uint32) public wins;

    function record(bytes32 digest, bool won, uint32 score) external {
        if (won) wins[msg.sender]++;
        emit Result(msg.sender, digest, won, score, uint64(block.timestamp));
    }
}
