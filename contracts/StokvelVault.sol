// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title StokvelVault
/// @notice A rotating savings club. Every member signs, pays the same amount each
///         round, and the whole pot goes to one member per round, in join order.
/// @dev The bot deploys it with the member list. Each member signs accept() from
///      their own wallet; nobody (including the bot) can sign or pay for them.
contract StokvelVault {
    uint256 public constant MAX_MEMBERS = 8; // WhatsApp Groups API cap

    uint256 public immutable contribution; // wei each member pays per round
    address[] public members;              // payout order = join order
    uint256 public round = 1;              // starts at round 1

    mapping(address => bool) public isMember;
    mapping(address => bool) public hasAccepted;
    mapping(uint256 => mapping(address => bool)) public hasPaid; // round => member => paid
    mapping(uint256 => uint256) public paidCount;                // round => how many paid

    event Accepted(address indexed member);
    event Contributed(address indexed member, uint256 indexed round, uint256 amount);
    event PaidOut(address indexed to, uint256 indexed round, uint256 amount);

    modifier onlyMember() {
        require(isMember[msg.sender], "Not a member");
        _;
    }

    constructor(uint256 contributionWei, address[] memory memberList) {
        require(memberList.length >= 1 && memberList.length <= MAX_MEMBERS, "Need 1 to 8 members");
        for (uint256 i = 0; i < memberList.length; i++) {
            require(!isMember[memberList[i]], "Duplicate member");
            isMember[memberList[i]] = true;
        }
        members = memberList;
        contribution = contributionWei;
    }

    function accept() external onlyMember {
        hasAccepted[msg.sender] = true;
        emit Accepted(msg.sender);
    }

    function contribute() external payable onlyMember {
        require(hasAccepted[msg.sender], "Sign accept() first");
        require(msg.value == contribution, "Wrong amount");
        require(!hasPaid[round][msg.sender], "Already paid this round");

        hasPaid[round][msg.sender] = true;
        paidCount[round] += 1;
        emit Contributed(msg.sender, round, msg.value);
    }

    /// @notice Anyone may call this; the pot can only go to the member whose turn it is.
    function payout() external {
        require(round <= members.length, "Stokvel finished");
        require(paidCount[round] == members.length, "Not everyone has paid");

        address to = members[round - 1];
        uint256 amount = contribution * members.length;
        uint256 paidRound = round;
        round += 1; // update state before sending money (blocks re-entry)

        (bool ok, ) = to.call{value: amount}("");
        require(ok, "Transfer failed");
        emit PaidOut(to, paidRound, amount);
    }

    function memberCount() external view returns (uint256) {
        return members.length;
    }
}
