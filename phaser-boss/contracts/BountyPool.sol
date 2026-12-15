// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// กองรางวัล USDT ของ Boss Mind: ใครก็ฝากได้ (โอน USDT เข้าสัญญา) เกม (owner) จ่ายรางวัลให้ผู้เล่นที่เก็บการ์ดเป็น NFT แล้ว
/// ต่อ 1 แมตช์จ่ายได้ครั้งเดียว และจ่ายไม่เกิน maxPayout ต่อครั้ง USDT บน KUB เป็น Tether แบบเก่า (transfer ไม่คืนค่า bool) จึงตรวจแบบ low-level
contract BountyPool {
    address public immutable token;
    address public owner;
    uint256 public immutable maxPayout;
    mapping(bytes32 => bool) public paid;

    event Paid(bytes32 indexed digest, address indexed to, uint256 amount);
    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor(address token_, uint256 maxPayout_) { token = token_; maxPayout = maxPayout_; owner = msg.sender; }

    function balance() external view returns (uint256 b) {
        (bool ok, bytes memory r) = token.staticcall(abi.encodeWithSelector(0x70a08231, address(this)));
        require(ok && r.length >= 32, "balance");
        b = abi.decode(r, (uint256));
    }

    function payout(address to, bytes32 digest, uint256 amount) external onlyOwner {
        require(!paid[digest], "paid");
        require(amount > 0 && amount <= maxPayout, "amount");
        paid[digest] = true;
        _send(to, amount);
        emit Paid(digest, to, amount);
    }

    /// กู้เงินคืนเจ้าของ (กรณีปิดกองรางวัล)
    function withdraw(uint256 amount) external onlyOwner { _send(owner, amount); }

    function _send(address to, uint256 amount) private {
        (bool ok, bytes memory r) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        require(ok && (r.length == 0 || abi.decode(r, (bool))), "transfer failed");
    }
}
